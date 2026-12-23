-- ProofLine PostgreSQL Schema (Production Reference DDL)
-- Matches the runtime encrypted repository model in server/store.ts

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS users (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email           TEXT UNIQUE NOT NULL,
  name            TEXT NOT NULL,
  password_hash   TEXT, -- scrypt salted hash; NULL for OAuth-only users
  auth_provider   TEXT NOT NULL DEFAULT 'credentials', -- 'credentials' | 'google'
  provider_sub    TEXT UNIQUE,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS resumes (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id           UUID REFERENCES users(id) ON DELETE CASCADE,
  guest_session_id  TEXT,
  title             TEXT NOT NULL,
  original_filename TEXT NOT NULL,
  mime_type         TEXT NOT NULL,
  file_size_bytes   INTEGER NOT NULL CHECK (file_size_bytes > 0 AND file_size_bytes <= 2097152),
  encrypted_blob    BYTEA, -- AES-256-GCM / Fernet encrypted original file bytes
  encryption_iv     BYTEA,
  encryption_tag    BYTEA,
  parsed_json       JSONB NOT NULL, -- Structured sections, layout flags, metadata
  working_text      TEXT NOT NULL,
  target_role       TEXT NOT NULL DEFAULT '',
  career_level      TEXT NOT NULL DEFAULT 'mid' CHECK (career_level IN ('entry', 'mid', 'senior', 'executive')),
  country_market    TEXT NOT NULL DEFAULT 'GLOBAL' CHECK (country_market IN ('GLOBAL', 'US', 'UK', 'IN', 'EU', 'CA', 'AU')),
  job_description   TEXT NOT NULL DEFAULT '',
  is_sample         BOOLEAN NOT NULL DEFAULT false,
  expires_at        TIMESTAMPTZ, -- Non-null (now() + 24 hours) for guest uploads
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT owner_or_guest CHECK (user_id IS NOT NULL OR guest_session_id IS NOT NULL OR is_sample = true)
);

CREATE INDEX IF NOT EXISTS idx_resumes_user ON resumes(user_id) WHERE user_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_resumes_guest ON resumes(guest_session_id) WHERE guest_session_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_resumes_expires ON resumes(expires_at) WHERE expires_at IS NOT NULL;

CREATE TABLE IF NOT EXISTS analysis_reports (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  resume_id       UUID NOT NULL REFERENCES resumes(id) ON DELETE CASCADE,
  version_number  INTEGER NOT NULL DEFAULT 1,
  total_score     INTEGER NOT NULL CHECK (total_score >= 0 AND total_score <= 100),
  category_scores JSONB NOT NULL,
  rule_results    JSONB NOT NULL, -- Exact 34 rule evaluations
  what_works      JSONB NOT NULL,
  fix_first       JSONB NOT NULL,
  jd_match        JSONB NOT NULL,
  scoring_version TEXT NOT NULL DEFAULT '1.0.0',
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_reports_resume ON analysis_reports(resume_id, version_number DESC);

CREATE TABLE IF NOT EXISTS rewrite_suggestions (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  resume_id       UUID NOT NULL REFERENCES resumes(id) ON DELETE CASCADE,
  rule_id         TEXT NOT NULL,
  original_text   TEXT NOT NULL,
  user_facts      TEXT NOT NULL DEFAULT '',
  suggested_text  TEXT, -- NULL when missing_facts questions are returned
  missing_facts   JSONB NOT NULL DEFAULT '[]'::jsonb,
  rationale       TEXT NOT NULL DEFAULT '',
  guardrail_pass  BOOLEAN NOT NULL DEFAULT true,
  guardrail_notes JSONB NOT NULL DEFAULT '[]'::jsonb,
  provider_name   TEXT NOT NULL,
  status          TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'edited', 'rejected')),
  final_text      TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_rewrites_resume ON rewrite_suggestions(resume_id);

CREATE TABLE IF NOT EXISTS rate_limits (
  bucket_key      TEXT PRIMARY KEY, -- e.g. 'ip:203.0.113.5:upload' or 'user:<uuid>:rewrite'
  window_start    TIMESTAMPTZ NOT NULL,
  request_count   INTEGER NOT NULL DEFAULT 1,
  expires_at      TIMESTAMPTZ NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_rate_limits_expires ON rate_limits(expires_at);
