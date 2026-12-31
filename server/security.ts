import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export const DATA_DIR = process.env.VERCEL
  ? path.resolve('/tmp', 'grobaax-data')
  : path.resolve(process.cwd(), 'data');
export const UPLOADS_DIR = path.resolve(DATA_DIR, 'uploads');

function resolveSessionSecret(): string {
  const explicit = process.env.SESSION_SECRET?.trim();
  if (explicit) return explicit;
  const serverKey = (process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  if (serverKey) {
    return crypto.createHmac('sha256', serverKey).update('grobaax-session-secret-v1').digest('hex');
  }
  return crypto.randomBytes(32).toString('hex');
}

const SESSION_SECRET = resolveSessionSecret();
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days

export function ensureDirectories(): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

export function generateId(prefix = 'id'): string {
  return `${prefix}_${crypto.randomBytes(8).toString('hex')}`;
}

export function generateCertificateNumber(): string {
  const year = new Date().getFullYear();
  const block1 = crypto.randomBytes(2).toString('hex').toUpperCase();
  const block2 = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `TCH-${year}-${block1}-${block2}`;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const parts = stored.split(':');
  if (parts.length !== 2) return false;
  const [salt, originalHash] = parts;
  if (!salt || !originalHash) return false;
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(originalHash, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export function signSessionToken(userId: string, role: string): string {
  const payload = Buffer.from(
    JSON.stringify({
      sub: userId,
      role,
      exp: Date.now() + SESSION_TTL_MS,
      jti: crypto.randomBytes(8).toString('hex'),
    })
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

export function verifySessionToken(token: string): { sub: string; role: string; exp: number } | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  if (!payload || !sig) return null;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!parsed || typeof parsed.sub !== 'string' || typeof parsed.exp !== 'number') return null;
    if (Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function safeText(input: unknown, maxLen = 500): string {
  if (typeof input !== 'string') return '';
  return input.trim().slice(0, maxLen);
}

export function safeEmail(input: unknown): string {
  if (typeof input !== 'string') return '';
  const cleaned = input.trim().toLowerCase().slice(0, 180);
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailRegex.test(cleaned) ? cleaned : '';
}

export function safeStringList(input: unknown, maxItems = 20, maxItemLen = 60): string[] {
  if (Array.isArray(input)) {
    return input
      .map((item) => safeText(item, maxItemLen))
      .filter(Boolean)
      .slice(0, maxItems);
  }
  if (typeof input === 'string') {
    return input
      .split(',')
      .map((item) => safeText(item, maxItemLen))
      .filter(Boolean)
      .slice(0, maxItems);
  }
  return [];
}

export function sanitizePhoneDigits(input: string): string {
  let digits = (input || '').replace(/\D/g, '');
  if (digits.startsWith('0') && digits.length === 11) {
    digits = `234${digits.slice(1)}`;
  }
  return digits.slice(0, 16);
}

export function isValidSafeImageUrl(url: unknown): boolean {
  if (typeof url !== 'string' || !url) return false;
  if (url.startsWith('/api/uploads/')) return /^\/api\/uploads\/[a-zA-Z0-9._-]+$/.test(url);
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function detectImageExtensionFromMagic(buf: Buffer): { ext: string; mime: string } | null {
  if (buf.length < 12) return null;
  // PNG
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
    return { ext: '.png', mime: 'image/png' };
  }
  // JPEG
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { ext: '.jpg', mime: 'image/jpeg' };
  }
  // WEBP
  if (
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { ext: '.webp', mime: 'image/webp' };
  }
  return null;
}

export function validateImageBase64(
  dataUrl: string
): { filename: string; buffer: Buffer; mime: string } | { error: string } {
  if (typeof dataUrl !== 'string' || !dataUrl.startsWith('data:image/')) {
    return { error: 'Please upload a valid PNG, JPEG, or WebP image.' };
  }
  const match = dataUrl.match(/^data:(image\/(?:png|jpeg|jpg|webp));base64,([A-Za-z0-9+/=]+)$/);
  if (!match) {
    return { error: 'Unsupported image format. Use PNG, JPEG, or WebP.' };
  }
  const buffer = Buffer.from(match[2], 'base64');
  if (buffer.length === 0 || buffer.length > 2 * 1024 * 1024) {
    return { error: 'Image file must be under 2 MB.' };
  }
  const detected = detectImageExtensionFromMagic(buffer);
  if (!detected) {
    return { error: 'Uploaded file does not match a valid PNG, JPEG, or WebP image.' };
  }
  const filename = `${crypto.randomUUID()}${detected.ext}`;
  return { filename, buffer, mime: detected.mime };
}

export function saveImageBufferLocally(
  filename: string,
  buffer: Buffer
): { url: string; filename: string } | { error: string } {
  ensureDirectories();
  const resolved = path.resolve(UPLOADS_DIR, filename);
  if (!resolved.startsWith(UPLOADS_DIR + path.sep)) {
    return { error: 'Invalid upload path.' };
  }
  fs.writeFileSync(resolved, buffer);
  return { url: `/api/uploads/${filename}`, filename };
}

export function saveValidatedImageBase64(dataUrl: string): { url: string; filename: string } | { error: string } {
  const validated = validateImageBase64(dataUrl);
  if ('error' in validated) return validated;
  return saveImageBufferLocally(validated.filename, validated.buffer);
}

export function timingSafeEqualStrings(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}
