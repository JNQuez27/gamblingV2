// Edit Profile rules. Name, birthdate and gender can change once every two
// weeks per field; username, bio and photo are free. Filling a field that was
// blank never starts the wait - only changing (or clearing) a filled one does.
export const EDIT_COOLDOWN_DAYS = 14;
const COOLDOWN_MS = EDIT_COOLDOWN_DAYS * 86_400_000;

export const LOCKABLE = ['first_name', 'middle_name', 'last_name', 'birthdate', 'gender'] as const;
export type Lockable = (typeof LOCKABLE)[number];
export type ChangedAt = Partial<Record<Lockable, string>>; // ISO timestamp of the last counted change
export type LockableValues = Record<Lockable, string | null | undefined>;

const blank = (v: string | null | undefined) => !v || !v.trim();

// When the field can be changed again, or null if it can be changed now.
// A blank field is always open.
export function unlocksOn(field: Lockable, value: string | null | undefined, changedAt: ChangedAt, now = Date.now()): Date | null {
  if (blank(value)) return null;
  const at = changedAt[field] ? Date.parse(changedAt[field]!) : NaN;
  if (Number.isNaN(at) || now - at >= COOLDOWN_MS) return null;
  return new Date(at + COOLDOWN_MS);
}

// Which fields this save counts as a change (was filled, now different), and
// the updated timestamps to store.
export function stampChanges(before: LockableValues, after: LockableValues, changedAt: ChangedAt, now = Date.now()) {
  const changed = LOCKABLE.filter((f) => !blank(before[f]) && (before[f] ?? '').trim() !== (after[f] ?? '').trim());
  const next: ChangedAt = { ...changedAt };
  for (const f of changed) next[f] = new Date(now).toISOString();
  return { changed, changedAt: next };
}

// 3-20 letters, numbers, dots or underscores. Returns a message, or null if fine.
export function usernameProblem(u: string): string | null {
  if (!/^[A-Za-z0-9_.]{3,20}$/.test(u.trim())) return 'Username: 3-20 letters, numbers, dots or underscores, no spaces.';
  return null;
}

// name@domain.tld - the ending must be 2+ letters (rejects "jim@gmail.q",
// "jim@gmail", spaces, double @). Returns a message, or null if fine.
// New passwords (sign-up / reset): 12+ chars with an uppercase letter, a number
// and a symbol. Not applied at sign-in, so older passwords still work.
export const PASSWORD_RULES: { label: string; ok: (p: string) => boolean }[] = [
  { label: '12+ characters', ok: (p) => p.length >= 12 },
  { label: 'uppercase', ok: (p) => /[A-Z]/.test(p) },
  { label: 'number', ok: (p) => /[0-9]/.test(p) },
  { label: 'symbol', ok: (p) => /[^A-Za-z0-9\s]/.test(p) },
];

// Rules met -> label: 0-2 Weak, 3 Medium, 4 Strong (only Strong is accepted).
export function passwordStrength(p: string): 'Weak' | 'Medium' | 'Strong' {
  const met = PASSWORD_RULES.filter((r) => r.ok(p)).length;
  return met === PASSWORD_RULES.length ? 'Strong' : met === PASSWORD_RULES.length - 1 ? 'Medium' : 'Weak';
}

export function passwordProblem(p: string): string | null {
  if (!PASSWORD_RULES.every((r) => r.ok(p)))
    return 'Password needs at least 12 characters, with an uppercase letter, a number and a symbol.';
  return null;
}

export function emailProblem(e: string): string | null {
  if (!e.trim()) return 'Enter your email address.';
  if (!/^[^\s@]+@([A-Za-z0-9-]+\.)+[A-Za-z]{2,}$/.test(e.trim())) return 'Enter a valid email address, like name@gmail.com.';
  return null;
}

// Gender options for onboarding and Edit Profile.
export const GENDERS = [
  { value: 'male', label: 'Male' },
  { value: 'female', label: 'Female' },
  { value: 'prefer_not', label: 'Prefer not to say' },
];
