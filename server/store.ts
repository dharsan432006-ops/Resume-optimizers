import fs from 'node:fs';
import path from 'node:path';
import type {
  AnalysisReport,
  ResumeRecord,
  ResumeSummary,
  RewriteSuggestion,
  UserPublic,
} from '../shared/types.ts';
import {
  createId,
  decryptBytes,
  encryptBytes,
  type EncryptedPayload,
} from './crypto.ts';

interface StoredUser extends UserPublic {
  passwordHash: string | null;
  providerSub: string | null;
}

interface StoredResume extends Omit<ResumeRecord, 'latestReport' | 'rewrites'> {
  encryptedBlob: EncryptedPayload | null;
}

interface RateLimitBucket {
  windowStart: number;
  count: number;
  expiresAt: number;
}

interface DatabaseState {
  users: StoredUser[];
  resumes: StoredResume[];
  analysisReports: AnalysisReport[];
  rewriteSuggestions: RewriteSuggestion[];
  rateLimits: Record<string, RateLimitBucket>;
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'proofline.db.json');

export const GUEST_RETENTION_MS = 24 * 60 * 60 * 1000; // 24 hours

function emptyState(): DatabaseState {
  return {
    users: [],
    resumes: [],
    analysisReports: [],
    rewriteSuggestions: [],
    rateLimits: {},
  };
}

export class ProofLineStore {
  private state: DatabaseState;
  private persistPath: string | null;

  constructor(persistPath: string | null = DB_FILE) {
    this.persistPath = persistPath;
    this.state = this.load();
  }

  private load(): DatabaseState {
    if (!this.persistPath) return emptyState();
    try {
      if (fs.existsSync(this.persistPath)) {
        const raw = fs.readFileSync(this.persistPath, 'utf8');
        const parsed = JSON.parse(raw) as Partial<DatabaseState>;
        return {
          users: parsed.users ?? [],
          resumes: parsed.resumes ?? [],
          analysisReports: parsed.analysisReports ?? [],
          rewriteSuggestions: parsed.rewriteSuggestions ?? [],
          rateLimits: parsed.rateLimits ?? {},
        };
      }
    } catch {
      // Corrupt or unreadable file resets cleanly in dev
    }
    return emptyState();
  }

  private save(): void {
    if (!this.persistPath) return;
    try {
      fs.mkdirSync(path.dirname(this.persistPath), { recursive: true });
      const tmp = `${this.persistPath}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(this.state), 'utf8');
      fs.renameSync(tmp, this.persistPath);
    } catch {
      // Best-effort persistence
    }
  }

  // --- Users ---
  findUserByEmail(email: string): StoredUser | undefined {
    const normalized = email.trim().toLowerCase();
    return this.state.users.find((u) => u.email.toLowerCase() === normalized);
  }

  findUserById(id: string): StoredUser | undefined {
    return this.state.users.find((u) => u.id === id);
  }

  createUser(input: {
    email: string;
    name: string;
    passwordHash: string | null;
    authProvider: 'credentials' | 'google';
    providerSub?: string | null;
  }): UserPublic {
    const user: StoredUser = {
      id: createId(),
      email: input.email.trim().toLowerCase(),
      name: input.name.trim(),
      passwordHash: input.passwordHash,
      authProvider: input.authProvider,
      providerSub: input.providerSub ?? null,
      createdAt: new Date().toISOString(),
    };
    this.state.users.push(user);
    this.save();
    return this.toPublicUser(user);
  }

  toPublicUser(user: StoredUser): UserPublic {
    return {
      id: user.id,
      email: user.email,
      name: user.name,
      authProvider: user.authProvider,
      createdAt: user.createdAt,
    };
  }

  // --- Resumes ---
  createResume(
    input: Omit<ResumeRecord, 'id' | 'createdAt' | 'updatedAt' | 'latestReport' | 'rewrites'>,
    rawFileBytes?: Buffer
  ): ResumeRecord {
    const now = new Date().toISOString();
    const encryptedBlob = rawFileBytes ? encryptBytes(rawFileBytes) : null;
    const record: StoredResume = {
      ...input,
      id: createId(),
      encryptedBlob,
      createdAt: now,
      updatedAt: now,
    };
    this.state.resumes.push(record);
    this.save();
    return this.stripBlob(record);
  }

  getResumeRawBytes(resumeId: string): Buffer | null {
    const found = this.state.resumes.find((r) => r.id === resumeId);
    if (!found || !found.encryptedBlob) return null;
    return decryptBytes(found.encryptedBlob);
  }

  getResumeById(id: string): ResumeRecord | null {
    this.purgeExpiredGuests();
    const found = this.state.resumes.find((r) => r.id === id);
    if (!found) return null;
    return this.hydrateResume(found);
  }

  getSampleResume(): ResumeRecord | null {
    const found = this.state.resumes.find((r) => r.isSample);
    if (!found) return null;
    return this.hydrateResume(found);
  }

  listResumesForOwner(owner: { userId?: string | null; guestSessionId?: string | null }): ResumeSummary[] {
    this.purgeExpiredGuests();
    const filtered = this.state.resumes.filter((r) => {
      if (r.isSample) return false;
      if (owner.userId && r.userId === owner.userId) return true;
      if (owner.guestSessionId && r.guestSessionId === owner.guestSessionId) return true;
      return false;
    });
    return filtered
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .map((r) => {
        const report = this.getLatestReport(r.id);
        return {
          id: r.id,
          title: r.title,
          originalFilename: r.originalFilename,
          targetRole: r.targetRole,
          careerLevel: r.careerLevel,
          countryMarket: r.countryMarket,
          totalScore: report?.totalScore ?? 0,
          versionNumber: report?.versionNumber ?? 1,
          isSample: r.isSample,
          expiresAt: r.expiresAt,
          createdAt: r.createdAt,
          updatedAt: r.updatedAt,
        };
      });
  }

  updateResume(
    id: string,
    patch: Partial<
      Pick<
        ResumeRecord,
        'title' | 'parsed' | 'workingText' | 'targetRole' | 'careerLevel' | 'countryMarket' | 'jobDescription'
      >
    >
  ): ResumeRecord | null {
    const found = this.state.resumes.find((r) => r.id === id);
    if (!found) return null;
    Object.assign(found, patch, { updatedAt: new Date().toISOString() });
    this.save();
    return this.hydrateResume(found);
  }

  deleteResume(id: string): boolean {
    const idx = this.state.resumes.findIndex((r) => r.id === id);
    if (idx === -1) return false;
    this.state.resumes.splice(idx, 1);
    this.state.analysisReports = this.state.analysisReports.filter((rep) => rep.resumeId !== id);
    this.state.rewriteSuggestions = this.state.rewriteSuggestions.filter((rw) => rw.resumeId !== id);
    this.save();
    return true;
  }

  claimGuestResumesForUser(guestSessionId: string, userId: string): number {
    let claimed = 0;
    for (const r of this.state.resumes) {
      if (r.guestSessionId === guestSessionId && !r.userId && !r.isSample) {
        r.userId = userId;
        r.expiresAt = null;
        r.updatedAt = new Date().toISOString();
        claimed += 1;
      }
    }
    if (claimed > 0) this.save();
    return claimed;
  }

  // --- Reports ---
  saveReport(report: Omit<AnalysisReport, 'id' | 'versionNumber' | 'createdAt'>): AnalysisReport {
    const existing = this.state.analysisReports.filter((r) => r.resumeId === report.resumeId);
    const maxVersion = existing.reduce((max, r) => Math.max(max, r.versionNumber), 0);
    const full: AnalysisReport = {
      ...report,
      id: createId(),
      versionNumber: maxVersion + 1,
      createdAt: new Date().toISOString(),
    };
    this.state.analysisReports.push(full);
    this.save();
    return full;
  }

  getLatestReport(resumeId: string): AnalysisReport | undefined {
    const reports = this.state.analysisReports
      .filter((r) => r.resumeId === resumeId)
      .sort((a, b) => b.versionNumber - a.versionNumber);
    return reports[0];
  }

  // --- Rewrites ---
  saveRewrite(input: Omit<RewriteSuggestion, 'id' | 'createdAt' | 'updatedAt'>): RewriteSuggestion {
    const now = new Date().toISOString();
    const record: RewriteSuggestion = {
      ...input,
      id: createId(),
      createdAt: now,
      updatedAt: now,
    };
    this.state.rewriteSuggestions.push(record);
    this.save();
    return record;
  }

  getRewriteById(id: string): RewriteSuggestion | undefined {
    return this.state.rewriteSuggestions.find((r) => r.id === id);
  }

  updateRewrite(
    id: string,
    patch: Partial<Pick<RewriteSuggestion, 'status' | 'finalText' | 'suggestedText'>>
  ): RewriteSuggestion | null {
    const found = this.state.rewriteSuggestions.find((r) => r.id === id);
    if (!found) return null;
    Object.assign(found, patch, { updatedAt: new Date().toISOString() });
    this.save();
    return found;
  }

  listRewritesForResume(resumeId: string): RewriteSuggestion[] {
    return this.state.rewriteSuggestions
      .filter((r) => r.resumeId === resumeId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  // --- Rate limiting ---
  checkRateLimit(bucketKey: string, limit: number, windowMs: number): {
    allowed: boolean;
    remaining: number;
    resetAt: number;
  } {
    const now = Date.now();
    const existing = this.state.rateLimits[bucketKey];
    if (!existing || existing.expiresAt <= now) {
      const expiresAt = now + windowMs;
      this.state.rateLimits[bucketKey] = { windowStart: now, count: 1, expiresAt };
      return { allowed: true, remaining: Math.max(0, limit - 1), resetAt: expiresAt };
    }
    if (existing.count >= limit) {
      return { allowed: false, remaining: 0, resetAt: existing.expiresAt };
    }
    existing.count += 1;
    return {
      allowed: true,
      remaining: Math.max(0, limit - existing.count),
      resetAt: existing.expiresAt,
    };
  }

  // --- 24h guest purge ---
  purgeExpiredGuests(nowMs: number = Date.now()): { purgedResumes: number; purgedRateLimits: number } {
    const expiredIds = new Set(
      this.state.resumes
        .filter((r) => !r.isSample && r.expiresAt && new Date(r.expiresAt).getTime() <= nowMs)
        .map((r) => r.id)
    );

    if (expiredIds.size > 0) {
      this.state.resumes = this.state.resumes.filter((r) => !expiredIds.has(r.id));
      this.state.analysisReports = this.state.analysisReports.filter((rep) => !expiredIds.has(rep.resumeId));
      this.state.rewriteSuggestions = this.state.rewriteSuggestions.filter((rw) => !expiredIds.has(rw.resumeId));
    }

    let purgedRateLimits = 0;
    for (const key of Object.keys(this.state.rateLimits)) {
      if (this.state.rateLimits[key].expiresAt <= nowMs) {
        delete this.state.rateLimits[key];
        purgedRateLimits += 1;
      }
    }

    if (expiredIds.size > 0 || purgedRateLimits > 0) {
      this.save();
    }
    return { purgedResumes: expiredIds.size, purgedRateLimits };
  }

  private stripBlob(record: StoredResume): ResumeRecord {
    const { encryptedBlob: _blob, ...rest } = record;
    return rest;
  }

  private hydrateResume(record: StoredResume): ResumeRecord {
    return {
      ...this.stripBlob(record),
      latestReport: this.getLatestReport(record.id),
      rewrites: this.listRewritesForResume(record.id),
    };
  }
}

export const store = new ProofLineStore();
