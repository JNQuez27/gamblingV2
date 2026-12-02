import { computeMilestones, longestCleanRun, cardMilestones, toggleFocus, isEarned, MAX_FOCUS } from './milestones';

const base = {
  bestStreak: 0,
  daysLogged: 0,
  diaryEntries: 0,
  honestSlipDays: 0,
  assessments: 0,
  hasSpendingLimit: false,
  underLimitThisMonth: false,
  planStepsDone: 0,
};

test('longestCleanRun counts consecutive clean days only', () => {
  expect(longestCleanRun([])).toBe(0);
  expect(
    longestCleanRun([
      { date: '2026-10-01', clean: true },
      { date: '2026-10-02', clean: true },
      { date: '2026-10-03', clean: false }, // slip breaks it
      { date: '2026-10-04', clean: true },
      { date: '2026-10-05', clean: true },
      { date: '2026-10-06', clean: true },
      { date: '2026-10-08', clean: true }, // gap breaks it
    ]),
  ).toBe(3);
});

test('computeMilestones: bet-free ladder uses the best streak', () => {
  const ms = computeMilestones({ ...base, bestStreak: 8 });
  const earned = ms.filter(isEarned).map((m) => m.id);
  expect(earned).toEqual(['betfree_1', 'betfree_3', 'betfree_7']);
  expect(ms.find((m) => m.id === 'betfree_14')?.current).toBe(8);
});

test('money milestones need a limit to count', () => {
  const noLimit = computeMilestones({ ...base, underLimitThisMonth: true });
  expect(isEarned(noLimit.find((m) => m.id === 'limit_kept')!)).toBe(false);
  const kept = computeMilestones({ ...base, hasSpendingLimit: true, underLimitThisMonth: true });
  expect(isEarned(kept.find((m) => m.id === 'limit_kept')!)).toBe(true);
});

test('cardMilestones: focus picks first, else closest to done', () => {
  const ms = computeMilestones({ ...base, bestStreak: 5, diaryEntries: 9 });
  expect(cardMilestones(ms, ['pgsi_1']).map((m) => m.id)).toEqual(['pgsi_1']);
  // diary_10 is 90% done, betfree_7 is 71% - nearest first, earned ones skipped
  expect(cardMilestones(ms, []).map((m) => m.id).slice(0, 2)).toEqual(['diary_10', 'betfree_7']);
});

test('toggleFocus caps at MAX_FOCUS and toggles off', () => {
  let f: string[] = [];
  for (const id of ['a', 'b', 'c', 'd']) f = toggleFocus(f, id);
  expect(f).toHaveLength(MAX_FOCUS);
  expect(toggleFocus(f, 'b')).toEqual(['a', 'c']);
});
