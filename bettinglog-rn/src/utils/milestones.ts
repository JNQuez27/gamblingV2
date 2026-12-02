// Milestones: research-informed recovery goals computed from the user's own
// logs. Bet-free milestones follow the ladder recovery programs and apps use
// (1 day, 3, 7, 14, 30, 60, 90, 180, 365); the rest reward the behaviours
// that keep recovery going (logging honestly, self-checks, a money limit,
// working the plan). Users pick up to MAX_FOCUS to focus on - self-chosen
// goals are followed through more often than assigned ones.

export const MAX_FOCUS = 3;

export type MilestoneGroup = 'Bet-free' | 'Showing up' | 'Self-knowledge' | 'Money' | 'Your plan';

export type MilestoneInputs = {
  bestStreak: number; // longest run of consecutive bet-free check-in days
  daysLogged: number; // distinct days with a check-in / diary entry
  diaryEntries: number;
  honestSlipDays: number; // hard days logged honestly
  assessments: number; // PGSI self-checks taken
  hasSpendingLimit: boolean;
  underLimitThisMonth: boolean;
  planStepsDone: number;
};

export type Milestone = {
  id: string;
  group: MilestoneGroup;
  icon: 'flame' | 'award' | 'trophy' | 'book' | 'check' | 'heart' | 'target' | 'wallet' | 'clipboard';
  title: string;
  why: string; // one line on why it matters - shown in the list
  unit: string; // "days", "entries"…
  current: number;
  target: number;
};

const bf = (days: number, title: string, why: string, icon: Milestone['icon'] = 'flame') => ({
  id: `betfree_${days}`,
  group: 'Bet-free' as const,
  icon,
  title,
  why,
  unit: days === 1 ? 'day' : 'days',
  target: days,
  pick: (i: MilestoneInputs) => i.bestStreak,
});

const DEFS: (Omit<Milestone, 'current'> & { pick: (i: MilestoneInputs) => number })[] = [
  bf(1, 'First bet-free day', 'Every streak starts with one day.'),
  bf(3, '72 hours', 'The first urges are usually the loudest - you rode them out.'),
  bf(7, 'One week of control', 'A full week shows the habit can bend.', 'award'),
  bf(14, 'Two-week streak', 'Two weeks of choosing something else.', 'award'),
  bf(30, 'One month bet-free', 'A month is a real turning point in recovery.', 'trophy'),
  bf(60, 'Two months bet-free', 'New routines are starting to stick.', 'trophy'),
  bf(90, '90 days strong', 'Around 90 days, new habits start to feel normal.', 'trophy'),
  bf(180, 'Half a year', 'Six months of keeping your money - and your time.', 'trophy'),
  bf(365, 'One year bet-free', 'A full year. That is a different life.', 'trophy'),
  { id: 'days_7', group: 'Showing up', icon: 'check', title: 'Check in 7 days', why: 'Noticing your days is the first skill.', unit: 'days', target: 7, pick: (i) => i.daysLogged },
  { id: 'days_30', group: 'Showing up', icon: 'check', title: 'Check in 30 days', why: 'A month of check-ins shows your real patterns.', unit: 'days', target: 30, pick: (i) => i.daysLogged },
  { id: 'diary_1', group: 'Showing up', icon: 'book', title: 'First diary note', why: 'Putting it into words takes some of its power away.', unit: 'note', target: 1, pick: (i) => i.diaryEntries },
  { id: 'diary_10', group: 'Showing up', icon: 'book', title: 'Consistent journaling', why: 'Ten notes start to reveal your triggers.', unit: 'notes', target: 10, pick: (i) => i.diaryEntries },
  { id: 'diary_50', group: 'Showing up', icon: 'book', title: 'Storyteller', why: 'Fifty notes - a real record of your journey.', unit: 'notes', target: 50, pick: (i) => i.diaryEntries },
  { id: 'honest_1', group: 'Showing up', icon: 'heart', title: 'Honest about a hard day', why: 'Logging a slip instead of hiding it is how recovery keeps going.', unit: 'day', target: 1, pick: (i) => i.honestSlipDays },
  { id: 'pgsi_1', group: 'Self-knowledge', icon: 'target', title: 'Know your score', why: 'A PGSI self-check shows where you stand.', unit: 'check', target: 1, pick: (i) => i.assessments },
  { id: 'pgsi_3', group: 'Self-knowledge', icon: 'target', title: 'Track your change', why: 'Three self-checks show your trend over time.', unit: 'checks', target: 3, pick: (i) => i.assessments },
  { id: 'limit_set', group: 'Money', icon: 'wallet', title: 'Set a spending limit', why: 'A clear line makes it easier to notice when you are near it.', unit: 'limit', target: 1, pick: (i) => (i.hasSpendingLimit ? 1 : 0) },
  { id: 'limit_kept', group: 'Money', icon: 'wallet', title: 'Stay under your limit', why: 'Keeping to your own limit this month.', unit: 'month', target: 1, pick: (i) => (i.hasSpendingLimit && i.underLimitThisMonth ? 1 : 0) },
  { id: 'plan_1', group: 'Your plan', icon: 'clipboard', title: 'First plan step done', why: 'One concrete step beats a perfect plan.', unit: 'step', target: 1, pick: (i) => i.planStepsDone },
  { id: 'plan_5', group: 'Your plan', icon: 'clipboard', title: 'Five plan steps done', why: 'Your plan is turning into habits.', unit: 'steps', target: 5, pick: (i) => i.planStepsDone },
];

export function computeMilestones(inputs: MilestoneInputs): Milestone[] {
  return DEFS.map(({ pick, ...d }) => ({ ...d, current: Math.max(0, pick(inputs)) }));
}

export const isEarned = (m: Milestone) => m.current >= m.target;
export const progressOf = (m: Milestone) => Math.min(1, m.current / m.target);

// Longest run of consecutive calendar days (YYYY-MM-DD keys) that were
// checked in and bet-free.
export function longestCleanRun(days: { date: string; clean: boolean }[]): number {
  const clean = days.filter((d) => d.clean).map((d) => Date.parse(`${d.date}T00:00:00Z`)).sort((a, b) => a - b);
  let best = 0;
  let run = 0;
  for (let i = 0; i < clean.length; i++) {
    run = i > 0 && clean[i] - clean[i - 1] === 86_400_000 ? run + 1 : 1;
    best = Math.max(best, run);
  }
  return best;
}

// What the Profile card shows: the user's focus picks (still unearned first),
// else the unearned milestones closest to done.
export function cardMilestones(all: Milestone[], focus: string[], count = 3): Milestone[] {
  const picked = focus.map((id) => all.find((m) => m.id === id)).filter((m): m is Milestone => !!m);
  if (picked.length) return picked.slice(0, count);
  return all
    .filter((m) => !isEarned(m))
    .sort((a, b) => progressOf(b) - progressOf(a) || a.target - b.target)
    .slice(0, count);
}

// Toggle a focus pick; refuses a 4th (returns the list unchanged).
export function toggleFocus(focus: string[], id: string): string[] {
  if (focus.includes(id)) return focus.filter((f) => f !== id);
  return focus.length >= MAX_FOCUS ? focus : [...focus, id];
}
