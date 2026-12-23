import type {
  CareerLevel,
  CountryMarket,
  ResumeRecord,
  ResumeSummary,
  RewriteStatus,
  RewriteSuggestion,
  UserPublic,
} from '../../shared/types';

async function parseJson<T>(res: Response): Promise<T> {
  const text = await res.text();
  let data: unknown = {};
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      throw new Error(`Unexpected server response (${res.status}).`);
    }
  }
  if (!res.ok) {
    const message =
      (data as { error?: string })?.error || `Request failed with status ${res.status}.`;
    throw new Error(message);
  }
  return data as T;
}

export const api = {
  async me(): Promise<{ user: UserPublic | null; googleOAuthConfigured: boolean }> {
    const res = await fetch('/api/auth/me', { credentials: 'same-origin' });
    return parseJson(res);
  },

  async register(body: { name: string; email: string; password: string }): Promise<{
    user: UserPublic;
    claimedResumes: number;
  }> {
    const res = await fetch('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify(body),
    });
    return parseJson(res);
  },

  async login(body: { email: string; password: string }): Promise<{
    user: UserPublic;
    claimedResumes: number;
  }> {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify(body),
    });
    return parseJson(res);
  },

  async logout(): Promise<void> {
    const res = await fetch('/api/auth/logout', {
      method: 'POST',
      credentials: 'same-origin',
    });
    await parseJson(res);
  },

  async getSample(): Promise<ResumeRecord> {
    const res = await fetch('/api/resumes/sample', { credentials: 'same-origin' });
    const data = await parseJson<{ resume: ResumeRecord }>(res);
    return data.resume;
  },

  async listResumes(): Promise<ResumeSummary[]> {
    const res = await fetch('/api/resumes', { credentials: 'same-origin' });
    const data = await parseJson<{ resumes: ResumeSummary[] }>(res);
    return data.resumes;
  },

  async getResume(id: string): Promise<ResumeRecord> {
    const res = await fetch(`/api/resumes/${encodeURIComponent(id)}`, {
      credentials: 'same-origin',
    });
    const data = await parseJson<{ resume: ResumeRecord }>(res);
    return data.resume;
  },

  async uploadResume(params: {
    file: File;
    targetRole: string;
    careerLevel: CareerLevel;
    countryMarket: CountryMarket;
    jobDescription: string;
  }): Promise<{ resume: ResumeRecord; scannedPdfDetected: boolean }> {
    const form = new FormData();
    form.append('file', params.file);
    form.append('targetRole', params.targetRole);
    form.append('careerLevel', params.careerLevel);
    form.append('countryMarket', params.countryMarket);
    form.append('jobDescription', params.jobDescription);
    const res = await fetch('/api/resumes/upload', {
      method: 'POST',
      credentials: 'same-origin',
      body: form,
    });
    return parseJson(res);
  },

  async submitTextResume(body: {
    title?: string;
    text: string;
    targetRole: string;
    careerLevel: CareerLevel;
    countryMarket: CountryMarket;
    jobDescription: string;
  }): Promise<ResumeRecord> {
    const res = await fetch('/api/resumes/text', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify(body),
    });
    const data = await parseJson<{ resume: ResumeRecord }>(res);
    return data.resume;
  },

  async rescoreResume(
    id: string,
    body: {
      workingText?: string;
      targetRole?: string;
      careerLevel?: CareerLevel;
      countryMarket?: CountryMarket;
      jobDescription?: string;
    }
  ): Promise<{ resume: ResumeRecord; clonedFromSample: boolean }> {
    const res = await fetch(`/api/resumes/${encodeURIComponent(id)}/rescore`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify(body),
    });
    return parseJson(res);
  },

  async deleteResume(id: string): Promise<void> {
    const res = await fetch(`/api/resumes/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      credentials: 'same-origin',
    });
    await parseJson(res);
  },

  async requestRewrite(body: {
    resumeId: string;
    ruleId: string;
    originalText: string;
    userFacts?: string;
    targetRole?: string;
    careerLevel?: CareerLevel;
  }): Promise<RewriteSuggestion> {
    const res = await fetch('/api/rewrites', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify(body),
    });
    const data = await parseJson<{ rewrite: RewriteSuggestion }>(res);
    return data.rewrite;
  },

  async decideRewrite(
    id: string,
    body: { status: Exclude<RewriteStatus, 'pending'>; finalText?: string }
  ): Promise<RewriteSuggestion> {
    const res = await fetch(`/api/rewrites/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify(body),
    });
    const data = await parseJson<{ rewrite: RewriteSuggestion }>(res);
    return data.rewrite;
  },

  exportUrl(id: string, format: 'docx' | 'pdf'): string {
    return `/api/resumes/${encodeURIComponent(id)}/export/${format}`;
  },
};
