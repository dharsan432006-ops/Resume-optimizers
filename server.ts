import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import cookieParser from 'cookie-parser';
import multer from 'multer';
import path from 'node:path';
import fs from 'node:fs';
import { z } from 'zod';
import { createServer as createViteServer } from 'vite';
import type { CareerLevel, CountryMarket, ResumeRecord } from './shared/types.ts';
import {
  createId,
  hashPassword,
  signSessionToken,
  verifyPassword,
  verifySessionToken,
} from './server/crypto.ts';
import {
  MAX_FILE_SIZE_BYTES,
  UploadValidationError,
  parsePlainTextResume,
  parseUploadedResume,
} from './server/parser.ts';
import { GUEST_RETENTION_MS, store } from './server/store.ts';
import { scoreResume } from './server/scoring.ts';
import {
  createDefaultLLMProvider,
  MockLLMProvider,
  runGuardedRewrite,
} from './server/ai/providers.ts';
import { exportResumeToDocx, exportResumeToPdf } from './server/exporter.ts';
import {
  SAMPLE_JOB_DESCRIPTION,
  SAMPLE_METADATA,
  SAMPLE_RESUME_TEXT,
} from './server/sampleData.ts';

const PORT = Number(process.env.PORT || 3000);
const AUTH_COOKIE = 'pl_session';
const GUEST_COOKIE = 'pl_guest';
const IS_PROD = process.env.NODE_ENV === 'production';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_FILE_SIZE_BYTES + 1024 },
});

const CareerLevelSchema = z.enum(['entry', 'mid', 'senior', 'executive']);
const CountryMarketSchema = z.enum(['GLOBAL', 'US', 'UK', 'IN', 'EU', 'CA', 'AU']);

function ensureSampleSeeded(): ResumeRecord {
  const existing = store.getSampleResume();
  if (existing && existing.latestReport) return existing;

  if (existing) {
    store.deleteResume(existing.id);
  }

  const parsed = parsePlainTextResume(SAMPLE_RESUME_TEXT, {
    fileType: 'pdf',
    pageCount: 1,
  });

  const sample = store.createResume({
    userId: null,
    guestSessionId: null,
    title: SAMPLE_METADATA.title,
    originalFilename: SAMPLE_METADATA.originalFilename,
    mimeType: 'application/pdf',
    fileSizeBytes: Buffer.byteLength(SAMPLE_RESUME_TEXT, 'utf8'),
    parsed,
    workingText: SAMPLE_RESUME_TEXT,
    targetRole: SAMPLE_METADATA.targetRole,
    careerLevel: SAMPLE_METADATA.careerLevel,
    countryMarket: SAMPLE_METADATA.countryMarket,
    jobDescription: SAMPLE_JOB_DESCRIPTION,
    isSample: true,
    expiresAt: null,
  });

  const scored = scoreResume({
    resumeId: sample.id,
    parsed,
    targetRole: sample.targetRole,
    careerLevel: sample.careerLevel,
    countryMarket: sample.countryMarket,
    jobDescription: sample.jobDescription,
  });
  store.saveReport(scored);
  return store.getResumeById(sample.id)!;
}

function getCookieOpts(maxAgeMs: number) {
  return {
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: IS_PROD && Boolean(process.env.APP_URL?.startsWith('https://')),
    maxAge: maxAgeMs,
    path: '/',
  };
}

function resolveAuth(req: Request, res: Response): {
  userId: string | null;
  guestSessionId: string;
} {
  const authPayload = verifySessionToken(req.cookies?.[AUTH_COOKIE]);
  let userId: string | null = null;
  if (authPayload && authPayload.kind === 'user') {
    const user = store.findUserById(authPayload.sub);
    if (user) userId = user.id;
  }

  const guestPayload = verifySessionToken(req.cookies?.[GUEST_COOKIE]);
  let guestSessionId = guestPayload && guestPayload.kind === 'guest' ? guestPayload.sub : '';
  if (!guestSessionId) {
    guestSessionId = createId();
    const token = signSessionToken({ sub: guestSessionId, kind: 'guest' }, 60 * 60 * 24 * 7);
    res.cookie(GUEST_COOKIE, token, getCookieOpts(7 * 24 * 60 * 60 * 1000));
  }

  return { userId, guestSessionId };
}

function canAccessResume(
  resume: ResumeRecord,
  caller: { userId: string | null; guestSessionId: string }
): boolean {
  if (resume.isSample) return true;
  if (caller.userId && resume.userId === caller.userId) return true;
  if (resume.guestSessionId && resume.guestSessionId === caller.guestSessionId) return true;
  return false;
}

function getClientIp(req: Request): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.length > 0) return fwd.split(',')[0].trim();
  return req.socket.remoteAddress || 'local';
}

function applyRateLimit(
  req: Request,
  res: Response,
  scope: string,
  limit: number,
  windowMs: number,
  userId?: string | null
): boolean {
  const actor = userId ? `user:${userId}` : `ip:${getClientIp(req)}`;
  const result = store.checkRateLimit(`${actor}:${scope}`, limit, windowMs);
  res.setHeader('X-RateLimit-Remaining', String(result.remaining));
  if (!result.allowed) {
    res.status(429).json({
      error: 'Too many requests. Please pause briefly and try again.',
      retryAfterSeconds: Math.max(1, Math.ceil((result.resetAt - Date.now()) / 1000)),
    });
    return false;
  }
  return true;
}

function safeDownloadFilename(title: string, ext: 'docx' | 'pdf'): string {
  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return `${slug || 'proofline-resume'}-ats.${ext}`;
}

async function createApp() {
  ensureSampleSeeded();

  // Background 24h guest purge sweep (every 15 minutes)
  const purgeTimer = setInterval(() => {
    store.purgeExpiredGuests();
  }, 15 * 60 * 1000);
  purgeTimer.unref?.();

  const app = express();
  app.set('trust proxy', 1);
  app.use(cookieParser());
  app.use(express.json({ limit: '1mb' }));

  // Basic security headers
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.get('/api/health', (_req, res) => {
    try {
      const provider = createDefaultLLMProvider();
      res.json({ ok: true, provider: provider.name });
    } catch {
      res.json({ ok: true, provider: 'unconfigured' });
    }
  });

  // --- Auth endpoints ---
  app.get('/api/auth/me', (req, res) => {
    const { userId } = resolveAuth(req, res);
    const user = userId ? store.findUserById(userId) : null;
    res.json({
      user: user ? store.toPublicUser(user) : null,
      googleOAuthConfigured: Boolean(process.env.GOOGLE_CLIENT_ID),
    });
  });

  app.post('/api/auth/register', (req, res) => {
    const schema = z.object({
      name: z.string().trim().min(2, 'Enter your full name.').max(80),
      email: z.string().trim().email('Enter a valid email address.').max(120),
      password: z.string().min(8, 'Password must be at least 8 characters.').max(128),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid registration data.' });
      return;
    }

    const { guestSessionId } = resolveAuth(req, res);
    if (!applyRateLimit(req, res, 'auth', 20, 15 * 60 * 1000)) return;

    if (store.findUserByEmail(parsed.data.email)) {
      res.status(409).json({ error: 'An account with this email already exists. Sign in instead.' });
      return;
    }

    const user = store.createUser({
      name: parsed.data.name,
      email: parsed.data.email,
      passwordHash: hashPassword(parsed.data.password),
      authProvider: 'credentials',
    });

    const claimed = store.claimGuestResumesForUser(guestSessionId, user.id);
    const token = signSessionToken({ sub: user.id, kind: 'user' }, 60 * 60 * 24 * 14);
    res.cookie(AUTH_COOKIE, token, getCookieOpts(14 * 24 * 60 * 60 * 1000));
    res.status(201).json({ user, claimedResumes: claimed });
  });

  app.post('/api/auth/login', (req, res) => {
    const schema = z.object({
      email: z.string().trim().email('Enter a valid email address.'),
      password: z.string().min(1, 'Enter your password.'),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid sign-in details.' });
      return;
    }

    const { guestSessionId } = resolveAuth(req, res);
    if (!applyRateLimit(req, res, 'auth', 25, 15 * 60 * 1000)) return;

    const user = store.findUserByEmail(parsed.data.email);
    if (!user || !user.passwordHash || !verifyPassword(parsed.data.password, user.passwordHash)) {
      res.status(401).json({ error: 'Incorrect email or password.' });
      return;
    }

    const claimed = store.claimGuestResumesForUser(guestSessionId, user.id);
    const token = signSessionToken({ sub: user.id, kind: 'user' }, 60 * 60 * 24 * 14);
    res.cookie(AUTH_COOKIE, token, getCookieOpts(14 * 24 * 60 * 60 * 1000));
    res.json({ user: store.toPublicUser(user), claimedResumes: claimed });
  });

  app.post('/api/auth/logout', (_req, res) => {
    res.clearCookie(AUTH_COOKIE, { path: '/' });
    res.json({ ok: true });
  });

  // --- Sample Resume ---
  app.get('/api/resumes/sample', (_req, res) => {
    const sample = ensureSampleSeeded();
    res.json({ resume: sample });
  });

  // --- List caller's resumes ---
  app.get('/api/resumes', (req, res) => {
    const caller = resolveAuth(req, res);
    const resumes = store.listResumesForOwner(caller);
    res.json({ resumes });
  });

  // --- Upload & Parse PDF/DOCX ---
  app.post('/api/resumes/upload', (req, res) => {
    const caller = resolveAuth(req, res);
    if (!applyRateLimit(req, res, 'upload', 30, 15 * 60 * 1000, caller.userId)) return;

    upload.single('file')(req, res, async (multerErr: unknown) => {
      if (multerErr) {
        if (multerErr instanceof multer.MulterError && multerErr.code === 'LIMIT_FILE_SIZE') {
          res.status(413).json({
            error: 'File exceeds the 2 MB maximum upload limit. Export a smaller PDF or DOCX.',
            code: 'FILE_TOO_LARGE',
          });
          return;
        }
        res.status(400).json({ error: 'Upload failed. Please try again with a valid PDF or DOCX.' });
        return;
      }

      const file = req.file;
      if (!file) {
        res.status(400).json({ error: 'Select a PDF or DOCX file to analyze.' });
        return;
      }

      const targetRole = String(req.body?.targetRole ?? '').trim().slice(0, 120);
      const careerLevelRaw = CareerLevelSchema.safeParse(req.body?.careerLevel ?? 'mid');
      const countryRaw = CountryMarketSchema.safeParse(req.body?.countryMarket ?? 'GLOBAL');
      const jobDescription = String(req.body?.jobDescription ?? '').trim().slice(0, 12000);

      const careerLevel: CareerLevel = careerLevelRaw.success ? careerLevelRaw.data : 'mid';
      const countryMarket: CountryMarket = countryRaw.success ? countryRaw.data : 'GLOBAL';

      try {
        if (file.size > MAX_FILE_SIZE_BYTES || file.buffer.length > MAX_FILE_SIZE_BYTES) {
          throw new UploadValidationError(
            'File exceeds the 2 MB maximum upload limit.',
            'FILE_TOO_LARGE',
            413
          );
        }

        const parsed = await parseUploadedResume(file.buffer, file.originalname);
        const title = file.originalname.replace(/\.(pdf|docx)$/i, '').replace(/[_-]+/g, ' ').trim() || 'Uploaded Resume';

        const resume = store.createResume(
          {
            userId: caller.userId,
            guestSessionId: caller.guestSessionId,
            title,
            originalFilename: file.originalname,
            mimeType: parsed.layout.fileType === 'pdf'
              ? 'application/pdf'
              : 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
            fileSizeBytes: file.buffer.length,
            parsed,
            workingText: parsed.rawText,
            targetRole,
            careerLevel,
            countryMarket,
            jobDescription,
            isSample: false,
            expiresAt: caller.userId ? null : new Date(Date.now() + GUEST_RETENTION_MS).toISOString(),
          },
          file.buffer
        );

        const scored = scoreResume({
          resumeId: resume.id,
          parsed,
          targetRole,
          careerLevel,
          countryMarket,
          jobDescription,
        });
        const report = store.saveReport(scored);

        res.status(201).json({
          resume: {
            ...resume,
            latestReport: report,
            rewrites: [],
          },
          scannedPdfDetected: parsed.layout.isScannedPdf,
        });
      } catch (err) {
        if (err instanceof UploadValidationError) {
          res.status(err.status).json({ error: err.message, code: err.code });
          return;
        }
        console.error('Upload parsing error:', err);
        res.status(500).json({ error: 'Unable to parse resume right now. Please try another PDF or DOCX.' });
      }
    });
  });

  // --- Create from pasted text (also supports Scanned PDF recovery!) ---
  app.post('/api/resumes/text', (req, res) => {
    const caller = resolveAuth(req, res);
    if (!applyRateLimit(req, res, 'upload', 30, 15 * 60 * 1000, caller.userId)) return;

    const schema = z.object({
      title: z.string().trim().max(120).optional(),
      text: z.string().trim().min(40, 'Paste at least a few lines of resume text to analyze.').max(30000),
      targetRole: z.string().trim().max(120).optional().default(''),
      careerLevel: CareerLevelSchema.optional().default('mid'),
      countryMarket: CountryMarketSchema.optional().default('GLOBAL'),
      jobDescription: z.string().trim().max(12000).optional().default(''),
    });

    const parsedBody = schema.safeParse(req.body);
    if (!parsedBody.success) {
      res.status(400).json({ error: parsedBody.error.issues[0]?.message || 'Invalid resume text.' });
      return;
    }

    const parsed = parsePlainTextResume(parsedBody.data.text);
    const title = parsedBody.data.title || parsed.sections.contact[0] || 'Pasted Resume';
    const rawBytes = Buffer.from(parsedBody.data.text, 'utf8');

    const resume = store.createResume(
      {
        userId: caller.userId,
        guestSessionId: caller.guestSessionId,
        title,
        originalFilename: `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 32) || 'resume'}.txt`,
        mimeType: 'text/plain',
        fileSizeBytes: rawBytes.length,
        parsed,
        workingText: parsedBody.data.text,
        targetRole: parsedBody.data.targetRole,
        careerLevel: parsedBody.data.careerLevel,
        countryMarket: parsedBody.data.countryMarket,
        jobDescription: parsedBody.data.jobDescription,
        isSample: false,
        expiresAt: caller.userId ? null : new Date(Date.now() + GUEST_RETENTION_MS).toISOString(),
      },
      rawBytes
    );

    const scored = scoreResume({
      resumeId: resume.id,
      parsed,
      targetRole: resume.targetRole,
      careerLevel: resume.careerLevel,
      countryMarket: resume.countryMarket,
      jobDescription: resume.jobDescription,
    });
    const report = store.saveReport(scored);

    res.status(201).json({ resume: { ...resume, latestReport: report, rewrites: [] } });
  });

  // --- Fetch single resume ---
  app.get('/api/resumes/:id', (req, res) => {
    const caller = resolveAuth(req, res);
    const resume = store.getResumeById(req.params.id);
    if (!resume) {
      res.status(404).json({ error: 'Resume not found or guest copy has expired.' });
      return;
    }
    if (!canAccessResume(resume, caller)) {
      res.status(403).json({ error: 'You do not have access to this resume.' });
      return;
    }
    res.json({ resume });
  });

  // --- Re-score working resume / update targeting ---
  app.post('/api/resumes/:id/rescore', (req, res) => {
    const caller = resolveAuth(req, res);
    if (!applyRateLimit(req, res, 'rescore', 60, 15 * 60 * 1000, caller.userId)) return;

    const existing = store.getResumeById(req.params.id);
    if (!existing) {
      res.status(404).json({ error: 'Resume not found.' });
      return;
    }
    if (!canAccessResume(existing, caller)) {
      res.status(403).json({ error: 'You do not have access to this resume.' });
      return;
    }

    const schema = z.object({
      workingText: z.string().min(20).max(35000).optional(),
      targetRole: z.string().max(120).optional(),
      careerLevel: CareerLevelSchema.optional(),
      countryMarket: CountryMarketSchema.optional(),
      jobDescription: z.string().max(12000).optional(),
    });
    const parsedBody = schema.safeParse(req.body);
    if (!parsedBody.success) {
      res.status(400).json({ error: parsedBody.error.issues[0]?.message || 'Invalid update payload.' });
      return;
    }

    // Never mutate the shared sample record permanently; clone into a guest working copy on edit
    let target = existing;
    if (existing.isSample) {
      const nextText = parsedBody.data.workingText ?? existing.workingText;
      const nextParsed = parsePlainTextResume(nextText, existing.parsed.layout);
      target = store.createResume({
        userId: caller.userId,
        guestSessionId: caller.guestSessionId,
        title: `${existing.title.replace(/\s*\(Sample\)$/i, '')} (Draft)`,
        originalFilename: existing.originalFilename,
        mimeType: existing.mimeType,
        fileSizeBytes: Buffer.byteLength(nextText, 'utf8'),
        parsed: nextParsed,
        workingText: nextText,
        targetRole: parsedBody.data.targetRole ?? existing.targetRole,
        careerLevel: parsedBody.data.careerLevel ?? existing.careerLevel,
        countryMarket: parsedBody.data.countryMarket ?? existing.countryMarket,
        jobDescription: parsedBody.data.jobDescription ?? existing.jobDescription,
        isSample: false,
        expiresAt: caller.userId ? null : new Date(Date.now() + GUEST_RETENTION_MS).toISOString(),
      });
    } else {
      const nextText = parsedBody.data.workingText ?? existing.workingText;
      const nextParsed = parsePlainTextResume(nextText, existing.parsed.layout);
      const updated = store.updateResume(existing.id, {
        workingText: nextText,
        parsed: nextParsed,
        targetRole: parsedBody.data.targetRole ?? existing.targetRole,
        careerLevel: parsedBody.data.careerLevel ?? existing.careerLevel,
        countryMarket: parsedBody.data.countryMarket ?? existing.countryMarket,
        jobDescription: parsedBody.data.jobDescription ?? existing.jobDescription,
      });
      if (!updated) {
        res.status(404).json({ error: 'Resume not found.' });
        return;
      }
      target = updated;
    }

    const scored = scoreResume({
      resumeId: target.id,
      parsed: target.parsed,
      targetRole: target.targetRole,
      careerLevel: target.careerLevel,
      countryMarket: target.countryMarket,
      jobDescription: target.jobDescription,
    });
    const report = store.saveReport(scored);

    res.json({
      resume: {
        ...target,
        latestReport: report,
        rewrites: store.listRewritesForResume(target.id),
      },
      clonedFromSample: existing.isSample,
    });
  });

  // --- Instant delete-on-request ---
  app.delete('/api/resumes/:id', (req, res) => {
    const caller = resolveAuth(req, res);
    const existing = store.getResumeById(req.params.id);
    if (!existing) {
      res.status(404).json({ error: 'Resume not found.' });
      return;
    }
    if (existing.isSample) {
      res.status(400).json({ error: 'The public sample report cannot be deleted.' });
      return;
    }
    if (!canAccessResume(existing, caller)) {
      res.status(403).json({ error: 'You do not have permission to delete this resume.' });
      return;
    }
    store.deleteResume(existing.id);
    res.json({ ok: true, deletedId: existing.id });
  });

  // --- AI Rewrite with zero-fabrication guardrail ---
  app.post('/api/rewrites', async (req, res) => {
    const caller = resolveAuth(req, res);
    if (!applyRateLimit(req, res, 'rewrite', 40, 15 * 60 * 1000, caller.userId)) return;

    const schema = z.object({
      resumeId: z.string().min(1),
      ruleId: z.string().min(2).max(20),
      originalText: z.string().trim().min(5).max(800),
      userFacts: z.string().trim().max(600).optional().default(''),
      targetRole: z.string().trim().max(120).optional(),
      careerLevel: CareerLevelSchema.optional(),
    });
    const parsedBody = schema.safeParse(req.body);
    if (!parsedBody.success) {
      res.status(400).json({ error: parsedBody.error.issues[0]?.message || 'Invalid rewrite request.' });
      return;
    }

    const resume = store.getResumeById(parsedBody.data.resumeId);
    if (!resume) {
      res.status(404).json({ error: 'Resume not found.' });
      return;
    }
    if (!canAccessResume(resume, caller)) {
      res.status(403).json({ error: 'You do not have access to this resume.' });
      return;
    }

    let primaryProvider;
    try {
      primaryProvider = createDefaultLLMProvider();
    } catch (err) {
      res.status(503).json({
        error: err instanceof Error
          ? err.message
          : 'GEMINI_API_KEY is not configured. Add it in Settings > Secrets.',
      });
      return;
    }

    let result;
    try {
      result = await runGuardedRewrite(primaryProvider, {
        originalText: parsedBody.data.originalText,
        ruleId: parsedBody.data.ruleId,
        userFacts: parsedBody.data.userFacts,
        targetRole: parsedBody.data.targetRole ?? resume.targetRole,
        careerLevel: parsedBody.data.careerLevel ?? resume.careerLevel,
      });
    } catch (err) {
      console.error('AI rewrite provider error:', err);
      const status = (err as { status?: number })?.status;
      const message = err instanceof Error ? err.message : '';
      if (status === 401 || status === 403 || /PERMISSION_DENIED|API_KEY_INVALID/i.test(message)) {
        res.status(502).json({
          error: 'Gemini API authentication failed. Please check your GEMINI_API_KEY in Settings > Secrets.',
        });
        return;
      }
      if (status === 429 || /RESOURCE_EXHAUSTED/i.test(message)) {
        res.status(429).json({
          error: 'Gemini API quota reached momentarily. Please wait a moment or check billing in Settings > Secrets.',
        });
        return;
      }
      if (!(primaryProvider instanceof MockLLMProvider)) {
        res.status(502).json({
          error: 'The Gemini rewrite service encountered an error. Please try again in a moment.',
        });
        return;
      }
      res.status(500).json({ error: 'Unable to generate a rewrite right now.' });
      return;
    }

    const saved = store.saveRewrite({
      resumeId: resume.id,
      ruleId: parsedBody.data.ruleId,
      originalText: parsedBody.data.originalText,
      userFacts: parsedBody.data.userFacts,
      suggestedText: result.suggestedText,
      missingFacts: result.missingFacts,
      rationale: result.rationale,
      guardrailPass: result.guardrailPass,
      guardrailNotes: result.guardrailNotes,
      providerName: result.providerName,
      status: 'pending',
      finalText: null,
    });

    res.status(201).json({ rewrite: saved });
  });

  // --- Accept / Edit / Reject rewrite ---
  app.patch('/api/rewrites/:id', (req, res) => {
    const caller = resolveAuth(req, res);
    const rw = store.getRewriteById(req.params.id);
    if (!rw) {
      res.status(404).json({ error: 'Rewrite suggestion not found.' });
      return;
    }
    const resume = store.getResumeById(rw.resumeId);
    if (!resume || !canAccessResume(resume, caller)) {
      res.status(403).json({ error: 'You do not have access to this rewrite.' });
      return;
    }

    const schema = z.object({
      status: z.enum(['accepted', 'edited', 'rejected']),
      finalText: z.string().trim().max(900).optional(),
    });
    const parsedBody = schema.safeParse(req.body);
    if (!parsedBody.success) {
      res.status(400).json({ error: 'Invalid rewrite decision.' });
      return;
    }

    const nextFinal =
      parsedBody.data.status === 'rejected'
        ? null
        : (parsedBody.data.finalText || rw.suggestedText || rw.originalText);

    const updated = store.updateRewrite(rw.id, {
      status: parsedBody.data.status,
      finalText: nextFinal,
    });
    res.json({ rewrite: updated });
  });

  // --- Export clean single-column DOCX or PDF ---
  app.get('/api/resumes/:id/export/:format', async (req, res) => {
    const caller = resolveAuth(req, res);
    const resume = store.getResumeById(req.params.id);
    if (!resume) {
      res.status(404).json({ error: 'Resume not found.' });
      return;
    }
    if (!canAccessResume(resume, caller)) {
      res.status(403).json({ error: 'You do not have access to this resume.' });
      return;
    }

    const format = req.params.format.toLowerCase();
    try {
      if (format === 'docx') {
        const buffer = await exportResumeToDocx(resume.parsed);
        res.setHeader(
          'Content-Type',
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
        );
        res.setHeader(
          'Content-Disposition',
          `attachment; filename="${safeDownloadFilename(resume.title, 'docx')}"`
        );
        res.send(buffer);
        return;
      }
      if (format === 'pdf') {
        const buffer = await exportResumeToPdf(resume.parsed);
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader(
          'Content-Disposition',
          `attachment; filename="${safeDownloadFilename(resume.title, 'pdf')}"`
        );
        res.send(buffer);
        return;
      }
      res.status(400).json({ error: 'Export format must be "docx" or "pdf".' });
    } catch (err) {
      console.error('Export error:', err);
      res.status(500).json({ error: 'Unable to export resume file right now.' });
    }
  });

  // --- Cleanup endpoint for 24h guest purge ---
  app.post('/api/maintenance/purge-guests', (req, res) => {
    const expected = process.env.MAINTENANCE_TOKEN;
    if (expected && req.headers['x-maintenance-token'] !== expected) {
      res.status(403).json({ error: 'Forbidden.' });
      return;
    }
    const result = store.purgeExpiredGuests();
    res.json({ ok: true, ...result });
  });

  // Fallback for unknown API routes
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API route not found.' });
  });

  // Error handler
  app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
    console.error('Unhandled server error:', err);
    res.status(500).json({ error: 'An unexpected server error occurred.' });
  });

  // Mount Vite in dev or static dist in production
  const distDir = path.resolve(process.cwd(), 'dist');
  if (!IS_PROD) {
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, watch: null },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ProofLine server running on http://localhost:${PORT}`);
  });
}

createApp().catch((err) => {
  console.error('Failed to start ProofLine server:', err);
  process.exit(1);
});
