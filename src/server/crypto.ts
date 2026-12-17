import crypto from 'node:crypto';

export interface EncryptedPayload {
  packed: string;
  algorithm: 'AES-256-GCM';
  keyVersion: string;
  iv: string;
  tag: string;
  ciphertext: string;
}

export interface SignedReceipt {
  receiptId: string;
  receiptSignature: string;
  verifiedAt: number;
}

const KEY_VERSION = 'v1';

const FALLBACK_ENCRYPTION_SECRET = 'takadear-1e124-aes256-gcm-master-fallback-key';
const FALLBACK_SIGNING_SECRET = 'takadear-1e124-hmac-sha256-signing-fallback-key';

function deriveKey(raw: string): Buffer {
  return crypto.createHash('sha256').update(raw, 'utf8').digest();
}

function getEncryptionKey(): Buffer {
  const raw =
    process.env.ENCRYPTION_SECRET ||
    process.env.API_SIGNING_SECRET ||
    FALLBACK_ENCRYPTION_SECRET;
  return deriveKey(raw);
}

function getDecryptionKeyCandidates(): Buffer[] {
  const rawCandidates = [
    process.env.ENCRYPTION_SECRET,
    process.env.API_SIGNING_SECRET,
    FALLBACK_ENCRYPTION_SECRET,
    FALLBACK_SIGNING_SECRET,
  ].filter((v): v is string => typeof v === 'string' && v.trim().length > 0);

  const uniqueRaw = Array.from(new Set(rawCandidates));
  return uniqueRaw.map((raw) => deriveKey(raw));
}

function getSigningKey(): Buffer {
  const raw =
    process.env.API_SIGNING_SECRET ||
    process.env.ENCRYPTION_SECRET ||
    FALLBACK_SIGNING_SECRET;
  return deriveKey(raw);
}

export function encryptSensitiveData(plaintext: string): EncryptedPayload {
  const key = getEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();

  const ivB64 = iv.toString('base64url');
  const tagB64 = tag.toString('base64url');
  const cipherB64 = encrypted.toString('base64url');

  return {
    packed: `${KEY_VERSION}.${ivB64}.${tagB64}.${cipherB64}`,
    algorithm: 'AES-256-GCM',
    keyVersion: KEY_VERSION,
    iv: ivB64,
    tag: tagB64,
    ciphertext: cipherB64,
  };
}

export function decryptSensitiveData(packed: string): string {
  const parts = packed.split('.');
  if (parts.length !== 4 || parts[0] !== KEY_VERSION) {
    throw new Error('Invalid encrypted payload format');
  }
  const [, ivB64, tagB64, cipherB64] = parts;
  const iv = Buffer.from(ivB64, 'base64url');
  const tag = Buffer.from(tagB64, 'base64url');
  const ciphertext = Buffer.from(cipherB64, 'base64url');

  if (iv.length !== 12 || tag.length !== 16) {
    throw new Error('Invalid AES-256-GCM authentication envelope');
  }

  let lastErr: unknown = null;
  for (const key of getDecryptionKeyCandidates()) {
    try {
      const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
      decipher.setAuthTag(tag);
      const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
      return decrypted.toString('utf8');
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error('Failed to decrypt or authenticate payload');
}

function canonicalize(input: Record<string, unknown>): string {
  const sortedKeys = Object.keys(input).sort();
  const ordered: Record<string, unknown> = {};
  for (const k of sortedKeys) {
    ordered[k] = input[k];
  }
  return JSON.stringify(ordered);
}

export function signTransactionPayload(payload: Record<string, unknown>): SignedReceipt {
  const receiptId = `rcpt_${crypto.randomBytes(8).toString('hex')}`;
  const verifiedAt = Date.now();
  const message = canonicalize({ ...payload, receiptId, verifiedAt });
  const hmac = crypto.createHmac('sha256', getSigningKey()).update(message).digest('hex');

  return {
    receiptId,
    receiptSignature: hmac,
    verifiedAt,
  };
}

export function verifyTransactionSignature(
  payload: Record<string, unknown>,
  receiptId: string,
  verifiedAt: number,
  signature: string
): boolean {
  const message = canonicalize({ ...payload, receiptId, verifiedAt });
  const expected = crypto.createHmac('sha256', getSigningKey()).update(message).digest('hex');
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(signature, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

const AD_SESSION_PREFIX = 'ad1';
const AD_SESSION_MAX_AGE_MS = 15 * 60 * 1000;
const consumedAdNonces = new Map<string, number>();

function pruneConsumedAdNonces(nowMs: number): void {
  if (consumedAdNonces.size < 100) return;
  for (const [nonce, expiresAt] of consumedAdNonces.entries()) {
    if (expiresAt <= nowMs) {
      consumedAdNonces.delete(nonce);
    }
  }
}

export interface IssuedAdWatchSession {
  sessionToken: string;
  issuedAt: number;
  minSeconds: number;
  expiresAt: number;
}

export function issueAdWatchSessionToken(
  uid: string,
  minSeconds = 20,
  nowMs: number = Date.now()
): IssuedAdWatchSession {
  const cleanMinSeconds = Math.max(10, Math.min(120, Math.round(Number(minSeconds) || 20)));
  const nonce = crypto.randomBytes(12).toString('hex');
  const payload = {
    uid,
    nonce,
    iatMs: nowMs,
    minSeconds: cleanMinSeconds,
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSigningKey())
    .update(`${AD_SESSION_PREFIX}.${payloadB64}`)
    .digest('hex');

  return {
    sessionToken: `${AD_SESSION_PREFIX}.${payloadB64}.${sig}`,
    issuedAt: nowMs,
    minSeconds: cleanMinSeconds,
    expiresAt: nowMs + AD_SESSION_MAX_AGE_MS,
  };
}

export function verifyAdWatchSessionToken(
  token: string,
  uid: string,
  requiredMinSeconds = 20,
  nowMs: number = Date.now(),
  options?: { consume?: boolean }
): { ok: true; nonce: string; elapsedMs: number } | { ok: false; error: string } {
  if (typeof token !== 'string' || !token.trim()) {
    return { ok: false, error: 'অ্যাড দেখার সেশন টোকেন পাওয়া যায়নি' };
  }
  const parts = token.trim().split('.');
  if (parts.length !== 3 || parts[0] !== AD_SESSION_PREFIX) {
    return { ok: false, error: 'অবৈধ অ্যাড সেশন টোকেন' };
  }
  const [, payloadB64, sigHex] = parts;
  const expectedSig = crypto
    .createHmac('sha256', getSigningKey())
    .update(`${AD_SESSION_PREFIX}.${payloadB64}`)
    .digest('hex');

  const a = Buffer.from(expectedSig, 'utf8');
  const b = Buffer.from(sigHex, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { ok: false, error: 'অ্যাড সেশন স্বাক্ষর যাচাই ব্যর্থ হয়েছে' };
  }

  let parsed: { uid?: unknown; nonce?: unknown; iatMs?: unknown; minSeconds?: unknown };
  try {
    parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as {
      uid?: unknown;
      nonce?: unknown;
      iatMs?: unknown;
      minSeconds?: unknown;
    };
  } catch {
    return { ok: false, error: 'অ্যাড সেশন ডাটা পড়া যায়নি' };
  }

  if (
    parsed.uid !== uid ||
    typeof parsed.nonce !== 'string' ||
    parsed.nonce.length < 8 ||
    typeof parsed.iatMs !== 'number' ||
    !Number.isFinite(parsed.iatMs)
  ) {
    return { ok: false, error: 'অ্যাড সেশন মালিকানা যাচাই ব্যর্থ হয়েছে' };
  }

  pruneConsumedAdNonces(nowMs);
  if (consumedAdNonces.has(parsed.nonce)) {
    return { ok: false, error: 'এই অ্যাডের রিওয়ার্ড ইতিমধ্যেই দাবি করা হয়েছে' };
  }

  const elapsedMs = nowMs - parsed.iatMs;
  if (elapsedMs > AD_SESSION_MAX_AGE_MS) {
    return { ok: false, error: 'অ্যাড সেশনের মেয়াদ শেষ হয়েছে, অনুগ্রহ করে নতুন করে অ্যাড দেখুন' };
  }

  const tokenMinSec = Number(parsed.minSeconds || 20);
  const effectiveMinSec = Math.max(10, Math.min(120, Math.max(tokenMinSec, Number(requiredMinSeconds) || 20)));
  const minElapsedMs = effectiveMinSec * 1000 - 1000;
  if (elapsedMs < minElapsedMs) {
    const remainingSec = Math.max(1, Math.ceil((minElapsedMs - elapsedMs) / 1000));
    return {
      ok: false,
      error: `পুরস্কার পেতে এখনো কমপক্ষে ${remainingSec} সেকেন্ড অ্যাডটি দেখতে হবে`,
    };
  }

  if (options?.consume !== false) {
    consumedAdNonces.set(parsed.nonce, parsed.iatMs + AD_SESSION_MAX_AGE_MS);
  }

  return { ok: true, nonce: parsed.nonce, elapsedMs };
}

export interface DerivedTelegramCredentials {
  actorUid: string;
  telegramId: string;
  authEmail: string;
  authPassword: string;
}

export function deriveTelegramFirebaseCredentials(telegramId: string): DerivedTelegramCredentials {
  const cleanId = telegramId.trim();
  if (!/^[1-9]\d{0,18}$/.test(cleanId)) {
    throw new Error('Invalid Telegram user ID');
  }
  const signingKey = getSigningKey();
  const shortTag = crypto
    .createHmac('sha256', signingKey)
    .update(`tg-email:${cleanId}`)
    .digest('hex')
    .slice(0, 12);
  const authPassword = crypto
    .createHmac('sha256', signingKey)
    .update(`tg-pass:${cleanId}`)
    .digest('base64url')
    .slice(0, 32);

  return {
    actorUid: `tg_${cleanId}`,
    telegramId: cleanId,
    authEmail: `tg_${cleanId}-${shortTag}@tg.takadear.app`,
    authPassword,
  };
}

const TG_SESSION_PREFIX = 'tg1';
const TG_SESSION_TTL_MS = 24 * 60 * 60 * 1000;

export interface VerifiedTelegramSession {
  actorUid: string;
  telegramId: string;
  username: string | null;
  issuedAt: number;
  expiresAt: number;
}

export function issueTelegramSessionToken(
  telegramId: string,
  username: string | null = null,
  nowMs: number = Date.now()
): { sessionToken: string; actorUid: string; expiresAt: number } {
  const cleanId = telegramId.trim();
  if (!/^[1-9]\d{0,18}$/.test(cleanId)) {
    throw new Error('Invalid Telegram user ID');
  }
  const actorUid = `tg_${cleanId}`;
  const expiresAt = nowMs + TG_SESSION_TTL_MS;
  const payload = {
    actorUid,
    telegramId: cleanId,
    username: username || null,
    iatMs: nowMs,
    expMs: expiresAt,
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSigningKey())
    .update(`${TG_SESSION_PREFIX}.${payloadB64}`)
    .digest('hex');

  return {
    sessionToken: `${TG_SESSION_PREFIX}.${payloadB64}.${sig}`,
    actorUid,
    expiresAt,
  };
}

export function verifyTelegramSessionToken(
  token: string,
  nowMs: number = Date.now()
): VerifiedTelegramSession {
  const parts = token.trim().split('.');
  if (parts.length !== 3 || parts[0] !== TG_SESSION_PREFIX) {
    throw new Error('Invalid Telegram session token format');
  }
  const [, payloadB64, sigHex] = parts;
  const expectedSig = crypto
    .createHmac('sha256', getSigningKey())
    .update(`${TG_SESSION_PREFIX}.${payloadB64}`)
    .digest('hex');

  const a = Buffer.from(expectedSig, 'utf8');
  const b = Buffer.from(sigHex, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    throw new Error('Invalid Telegram session token signature');
  }

  let parsed: {
    actorUid?: unknown;
    telegramId?: unknown;
    username?: unknown;
    iatMs?: unknown;
    expMs?: unknown;
  };
  try {
    parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as typeof parsed;
  } catch {
    throw new Error('Malformed Telegram session token payload');
  }

  if (
    typeof parsed.actorUid !== 'string' ||
    typeof parsed.telegramId !== 'string' ||
    !/^[1-9]\d{0,18}$/.test(parsed.telegramId) ||
    parsed.actorUid !== `tg_${parsed.telegramId}` ||
    typeof parsed.iatMs !== 'number' ||
    typeof parsed.expMs !== 'number'
  ) {
    throw new Error('Invalid Telegram session claims');
  }

  if (nowMs > parsed.expMs) {
    throw new Error('Telegram session token expired');
  }

  return {
    actorUid: parsed.actorUid,
    telegramId: parsed.telegramId,
    username: typeof parsed.username === 'string' ? parsed.username : null,
    issuedAt: parsed.iatMs,
    expiresAt: parsed.expMs,
  };
}
