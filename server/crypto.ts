import crypto from 'node:crypto';

const DEFAULT_DEV_SEED = 'proofline-local-dev-encryption-key-override-in-prod-v1';
const DEFAULT_SESSION_SEED = 'proofline-local-dev-session-secret-override-in-prod-v1';

function deriveEncryptionKey(rawKey?: string): Buffer {
  const source = rawKey && rawKey.trim().length > 0 ? rawKey.trim() : process.env.ENCRYPTION_KEY?.trim();
  if (source) {
    // Support 64-char hex or base64 32-byte key directly, otherwise SHA-256 derive 32 bytes
    if (/^[0-9a-fA-F]{64}$/.test(source)) {
      return Buffer.from(source, 'hex');
    }
    const asBase64 = Buffer.from(source, 'base64');
    if (asBase64.length === 32 && asBase64.toString('base64') === source) {
      return asBase64;
    }
    return crypto.createHash('sha256').update(source).digest();
  }
  return crypto.createHash('sha256').update(DEFAULT_DEV_SEED).digest();
}

function getSessionSecret(): string {
  const s = process.env.SESSION_SECRET?.trim();
  return s && s.length >= 16 ? s : DEFAULT_SESSION_SEED;
}

export interface EncryptedPayload {
  ciphertext: string; // base64
  iv: string; // base64
  tag: string; // base64
}

export function encryptBytes(plaintext: Buffer, rawKey?: string): EncryptedPayload {
  const key = deriveEncryptionKey(rawKey);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const tag = cipher.getAuthTag();
  return {
    ciphertext: encrypted.toString('base64'),
    iv: iv.toString('base64'),
    tag: tag.toString('base64'),
  };
}

export function decryptBytes(payload: EncryptedPayload, rawKey?: string): Buffer {
  const key = deriveEncryptionKey(rawKey);
  const iv = Buffer.from(payload.iv, 'base64');
  const tag = Buffer.from(payload.tag, 'base64');
  const ciphertext = Buffer.from(payload.ciphertext, 'base64');
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]);
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(keyHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

export interface SessionTokenPayload {
  sub: string;
  kind: 'user' | 'guest';
  exp: number;
}

export function signSessionToken(payload: Omit<SessionTokenPayload, 'exp'>, ttlSeconds: number): string {
  const full: SessionTokenPayload = {
    ...payload,
    exp: Math.floor(Date.now() / 1000) + ttlSeconds,
  };
  const body = Buffer.from(JSON.stringify(full), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', getSessionSecret()).update(body).digest('base64url');
  return `${body}.${sig}`;
}

export function verifySessionToken(token: string | undefined): SessionTokenPayload | null {
  if (!token) return null;
  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0) return null;
  const body = token.slice(0, dotIdx);
  const sig = token.slice(dotIdx + 1);
  const expected = crypto.createHmac('sha256', getSessionSecret()).update(body).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as SessionTokenPayload;
    if (!parsed.sub || !parsed.exp || parsed.exp < Math.floor(Date.now() / 1000)) return null;
    if (parsed.kind !== 'user' && parsed.kind !== 'guest') return null;
    return parsed;
  } catch {
    return null;
  }
}

export function createId(): string {
  return crypto.randomUUID();
}
