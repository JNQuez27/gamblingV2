import { buildGamblingNudge } from './nudgeEngine';

const base = { appName: 'Scatter Slots', source: 'app' as const, spendingSummary: null, streak: 0 };
const all = (ctx: Parameters<typeof buildGamblingNudge>[0]) => Array.from({ length: 8 }, () => buildGamblingNudge(ctx).body).join('\n');

test("nudges use the user's usual bet when set", () => {
  const text = all({ ...base, baseBet: 750 });
  expect(text).toContain('₱750');
  expect(text).toContain('About to bet your usual ₱750 on Scatter Slots? That\'s 53 jeepney rides.');
  expect(text).not.toContain('₱350');
});

test('falls back to the general figure without one', () => {
  const text = all({ ...base, baseBet: null });
  expect(text).toContain('₱350');
  expect(text).not.toContain('your usual');
});
