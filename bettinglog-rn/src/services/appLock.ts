import * as SecureStore from 'expo-secure-store';
import * as Crypto from 'expo-crypto';

// BettingLog's own app lock: a PIN, pattern or password set inside the app
// (separate from the phone's lock screen). Only a salted SHA-256 hash is kept,
// in the phone's encrypted SecureStore - the secret itself is never stored or
// sent anywhere. Per device.
export type LockType = 'pin' | 'pattern' | 'password';
type Stored = { type: LockType; salt: string; hash: string };

const KEY = 'app_lock_v2';
const FAILS_KEY = 'app_lock_fails_v2';
export const LOCK_AFTER_MS = 60_000; // background longer than this → lock again
export const MAX_TRIES = 5; // then a cooldown
export const COOLDOWN_MS = 30_000;

// Rules for a new secret. Returns an error message or null if acceptable.
export function checkNewSecret(type: LockType, secret: string): string | null {
  if (type === 'pin') return /^\d{4,6}$/.test(secret) ? null : 'Use 4 to 6 digits.';
  if (type === 'pattern') return secret.split('-').length >= 4 ? null : 'Connect at least 4 dots.';
  return secret.length >= 6 && /[a-zA-Z]/.test(secret) && /\d/.test(secret)
    ? null
    : 'Use at least 6 characters with letters and numbers.';
}

const hashOf = (salt: string, secret: string) =>
  Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, `${salt}:${secret}`);

async function read(): Promise<Stored | null> {
  try {
    const raw = await SecureStore.getItemAsync(KEY);
    return raw ? (JSON.parse(raw) as Stored) : null;
  } catch {
    return null;
  }
}

export async function getLockType(): Promise<LockType | null> {
  return (await read())?.type ?? null;
}

export async function setLock(type: LockType, secret: string): Promise<void> {
  const salt = Crypto.randomUUID();
  await SecureStore.setItemAsync(KEY, JSON.stringify({ type, salt, hash: await hashOf(salt, secret) }));
  await SecureStore.deleteItemAsync(FAILS_KEY).catch(() => {});
}

export async function clearLock(): Promise<void> {
  await SecureStore.deleteItemAsync(KEY).catch(() => {});
  await SecureStore.deleteItemAsync(FAILS_KEY).catch(() => {});
}

export type VerifyResult = { ok: true } | { ok: false; triesLeft: number; waitMs: number };

// Checks a secret, counting failed tries (kept across restarts so closing the
// app doesn't reset the limit). After MAX_TRIES wrong tries, COOLDOWN_MS wait.
export async function verify(secret: string): Promise<VerifyResult> {
  const stored = await read();
  if (!stored) return { ok: true };
  const fails = JSON.parse((await SecureStore.getItemAsync(FAILS_KEY)) ?? '{"n":0,"until":0}') as { n: number; until: number };
  const now = Date.now();
  if (fails.until > now) return { ok: false, triesLeft: 0, waitMs: fails.until - now };

  if ((await hashOf(stored.salt, secret)) === stored.hash) {
    await SecureStore.deleteItemAsync(FAILS_KEY).catch(() => {});
    return { ok: true };
  }
  const n = fails.n + 1;
  const locked = n >= MAX_TRIES;
  await SecureStore.setItemAsync(FAILS_KEY, JSON.stringify({ n: locked ? 0 : n, until: locked ? now + COOLDOWN_MS : 0 }));
  return { ok: false, triesLeft: locked ? 0 : MAX_TRIES - n, waitMs: locked ? COOLDOWN_MS : 0 };
}
