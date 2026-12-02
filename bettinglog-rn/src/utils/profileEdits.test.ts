import { unlocksOn, stampChanges, usernameProblem, emailProblem, passwordProblem, passwordStrength } from './profileEdits';

test('password strength label', () => {
  expect(passwordStrength('hello')).toBe('Weak');
  expect(passwordStrength('Hello2026')).toBe('Weak'); // 2 of 4
  expect(passwordStrength('Hello#2026')).toBe('Medium'); // 3 of 4
  expect(passwordStrength('Hello#World2026')).toBe('Strong');
});

test('password strength', () => {
  expect(passwordProblem('Betting#Log2026')).toBeNull();
  ['Short#1A', 'nouppercase#2026', 'NoNumberHere#!', 'NoSymbolHere2026', 'with space 2026A'].forEach((p) =>
    expect(passwordProblem(p)).not.toBeNull(),
  );
});

const DAY = 86_400_000;
const now = Date.parse('2026-10-07T00:00:00Z');
const empty = { first_name: null, middle_name: null, last_name: null, birthdate: null, gender: null };

test('filling a blank is free, changing a filled field starts the wait', () => {
  const before = { ...empty, first_name: 'Jim', last_name: 'Q' };
  const after = { ...before, first_name: 'Jimmy', birthdate: '2000-01-01', gender: 'male' };
  const r = stampChanges(before, after, {}, now);
  expect(r.changed).toEqual(['first_name']);
  expect(r.changedAt.first_name).toBe(new Date(now).toISOString());
});

test('clearing a filled field counts; same value with spaces does not', () => {
  const before = { ...empty, first_name: 'Jim', middle_name: 'R' };
  expect(stampChanges(before, { ...before, middle_name: '' }, {}, now).changed).toEqual(['middle_name']);
  expect(stampChanges(before, { ...before, first_name: ' Jim ' }, {}, now).changed).toEqual([]);
});

test('locked for 14 days, then open; blank fields are never locked', () => {
  const at = { first_name: new Date(now).toISOString() };
  expect(unlocksOn('first_name', 'Jim', at, now + 13 * DAY)?.getTime()).toBe(now + 14 * DAY);
  expect(unlocksOn('first_name', 'Jim', at, now + 14 * DAY)).toBeNull();
  expect(unlocksOn('first_name', '', at, now)).toBeNull();
  expect(unlocksOn('last_name', 'Q', at, now)).toBeNull();
});

test('username format', () => {
  expect(usernameProblem('jim_q.1')).toBeNull();
  expect(usernameProblem('jq')).not.toBeNull();
  expect(usernameProblem('jim q')).not.toBeNull();
});

test('email format', () => {
  ['jim@gmail.com', 'jim.q@uic.edu.ph', ' jim+bl@sub.mail.co '].forEach((e) => expect(emailProblem(e)).toBeNull());
  ['jim@gmail.q', 'jim@gmail', 'jim@@gmail.com', 'jim @gmail.com', 'jimgmail.com', '', 'jim@.com', 'jim@gmail.c0m'].forEach((e) =>
    expect(emailProblem(e)).not.toBeNull(),
  );
});
