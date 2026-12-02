import type { GamblingCategory } from '@/constants/gamblingApps';

// Content for the Learn tab. Every link was opened and checked on 2026-10-07;
// Philippine help comes first (numbers from PAGCOR's Responsible Gaming page
// and npgh.ph). Keep URLs to the specific page, never a bare homepage dressed
// up as a topic.

// ── Practices: tools for the moment an urge hits ────────────────
export type PracticeMode = 'breathe' | 'surf' | 'ground';
export interface Practice {
  mode: PracticeMode;
  label: string;
  minutes: number;
  useWhen: string;
  steps: string[];
}

export const PRACTICES: Practice[] = [
  {
    mode: 'breathe',
    label: 'Box Breathing',
    minutes: 3,
    useWhen: "Your heart is racing and you want to bet right now.",
    steps: ['Breathe in for 4', 'Hold for 4', 'Breathe out for 4', 'Hold for 4'],
  },
  {
    mode: 'surf',
    label: 'Urge Surfing',
    minutes: 10,
    useWhen: 'The pull to bet keeps coming back and you want to wait it out.',
    steps: [
      "Notice the urge without acting on it. Say to yourself: \"This is an urge. It will pass.\"",
      'Find where you feel it: chest, hands, stomach. Just notice it.',
      'Picture it as a wave. It is rising now, but every wave peaks and falls.',
      'Breathe slowly through the peak. You are still here, and you did not bet.',
    ],
  },
  {
    mode: 'ground',
    label: '5-4-3-2-1 Grounding',
    minutes: 5,
    useWhen: "You're bored, restless or stuck on your phone.",
    steps: ['5 things you can see', '4 things you can touch', '3 things you can hear', '2 things you can smell', '1 slow breath'],
  },
];

// ── Today's tip: one idea + one thing to do in the app ──────────
export type TipAction = 'diary' | 'spending' | 'share' | 'helpline' | 'exclusion' | 'practice';
export interface Tip {
  text: string;
  why: string;
  action: TipAction;
}

export const TIP_ACTION_LABEL: Record<TipAction, string> = {
  diary: 'Write in my diary',
  spending: 'Set my spending limit',
  share: 'Tell someone I trust',
  helpline: 'Call the free helpline',
  exclusion: 'See PAGCOR self-exclusion',
  practice: 'Try Urge Surfing',
};

export const DAILY_TIPS: Tip[] = [
  { text: 'Urges rise, peak and fall like waves. Most pass in 10 to 15 minutes if you wait.', why: 'Waiting even a few minutes breaks the automatic "see app, tap bet" habit.', action: 'practice' },
  { text: 'Delay, don\'t decide. Tell yourself "not now, maybe in an hour."', why: 'A delay turns a reflex into a choice, and most urges are gone within the hour.', action: 'practice' },
  { text: 'Name your trigger. Boredom, stress and payday are the common ones.', why: "Once you know when urges come, you can plan for that moment.", action: 'diary' },
  { text: 'Tell one person you trust about your goal.', why: 'Gambling grows in secret. Saying it out loud makes the goal real.', action: 'share' },
  { text: 'Track every bet for one week, no judgement.', why: 'Seeing the real total is more convincing than any warning.', action: 'diary' },
  { text: 'Chasing losses is the trap. The game does not remember your last bet.', why: 'Each bet starts from zero, and the house edge never changes.', action: 'spending' },
  { text: 'Give your money a job before payday: bills, food, savings.', why: 'Money that already has a job is harder to bet.', action: 'spending' },
  { text: 'HALT: Hungry, Angry, Lonely, Tired. Fix those first.', why: 'These four states weaken self-control the most.', action: 'diary' },
  { text: 'Blocking access is a strength, not a defeat.', why: 'Self-exclusion takes the decision away on your worst days.', action: 'exclusion' },
  { text: "A slip you log honestly is information, not failure.", why: 'People who keep tracking after a slip recover faster than those who hide it.', action: 'diary' },
  { text: "You don't have to figure this out alone.", why: 'Talking to a counsellor doubles the tools you have. The PH helpline is free and 24/7.', action: 'helpline' },
];

// One tip per gambling type, shown when the user picked that kind of app.
export const TYPE_TIPS: Partial<Record<GamblingCategory, Tip>> = {
  sports: { text: 'Live "in-play" odds are built to keep you betting every minute.', why: 'The faster the bets, the faster the losses add up.', action: 'spending' },
  casino: { text: 'Slots never "warm up." Every spin is separate. A cold streak is not "due" to end.', why: 'Near-misses are losses designed to feel like almost-wins.', action: 'practice' },
  'e-sabong': { text: 'Back-to-back rounds give urges no time to fade.', why: 'A pause between rounds is a real tool. Even a short one helps.', action: 'practice' },
  lottery: { text: 'Small tickets add up. Count one month of tickets.', why: 'Frequency is the real cost, not the price of one ticket.', action: 'diary' },
  poker: { text: 'Skill lowers the house edge but never removes bad luck.', why: 'Chasing to "win it back" turns a bad night into a worse one.', action: 'spending' },
};

export const TYPE_LABEL: Record<GamblingCategory, string> = {
  casino: 'casino & slots',
  sports: 'sports betting',
  'e-sabong': 'e-sabong',
  lottery: 'lottery',
  poker: 'poker',
  other: 'gambling',
};

// ── Help in the Philippines ─────────────────────────────────────
export const PH_HELP = {
  npghTel: '0282489568', // National Problem Gambling Helpline, (02) 8248-9568, 24/7, free
  npghLabel: '(02) 8248-9568',
};

// ── Articles & services ─────────────────────────────────────────
export type ResourceGroup = 'Get support' | 'Self-help tools' | 'Understand';
export const RESOURCE_GROUPS: ResourceGroup[] = ['Get support', 'Self-help tools', 'Understand'];

export interface Resource {
  source: string;
  title: string;
  desc: string;
  group: ResourceGroup;
  url: string;
  ph?: boolean; // Philippine service
  topics?: GamblingCategory[];
}

export const RESOURCES: Resource[] = [
  // Philippines first
  { source: 'PAGCOR · NPGH', title: 'National Problem Gambling Helpline', desc: 'Free, confidential, 24/7 support from licensed counsellors. Call (02) 8248-9568, or message them on Viber or WhatsApp.', group: 'Get support', url: 'https://npgh.ph/', ph: true },
  { source: 'PAGCOR', title: 'Ban yourself from casinos and gambling sites', desc: 'Apply online to be blocked from licensed casinos and online gambling for 6 months, 1 year or 5 years.', group: 'Self-help tools', url: 'https://osea.pagcor.ph/', ph: true },
  { source: 'PAGCOR', title: 'Responsible gaming help in the Philippines', desc: 'Gamblers Anonymous PH, Bridges of Hope, and exclusion for a family member.', group: 'Get support', url: 'https://www.pagcor.ph/regulatory/responsible-gaming.php', ph: true },

  // Get support
  { source: 'Gamblers Anonymous', title: 'Meetings and the 20-question self-test', desc: 'A long-running fellowship of people recovering together.', group: 'Get support', url: 'https://gamblersanonymous.org/' },
  { source: 'Gambling Therapy', title: 'Free online groups and forums, worldwide', desc: 'Multilingual support community, including help for friends and family.', group: 'Get support', url: 'https://www.gamblingtherapy.org/' },
  { source: 'Gam-Anon', title: 'For family and friends of someone who gambles', desc: 'You are affected too. A fellowship for the people around the gambler.', group: 'Get support', url: 'https://www.gam-anon.org/' },

  // Self-help tools
  { source: 'GamCare', title: 'Recovery toolkit: workbook, blocking apps, money help', desc: 'A free self-guided workbook plus guides on blocking software and debt.', group: 'Self-help tools', url: 'https://www.gamcare.org.uk/self-help/' },
  { source: 'GamCare', title: 'Money and debt: getting back in control', desc: 'Block gambling payments, handle debt and protect your money.', group: 'Self-help tools', url: 'https://www.gamcare.org.uk/self-help/managing-your-money/' },
  { source: 'SMART Recovery', title: 'CBT tools for beating urges', desc: 'Urge logs, cost-benefit worksheets and change plans backed by science.', group: 'Self-help tools', url: 'https://smartrecovery.org/gambling-addiction' },
  { source: 'NCPG', title: 'Safer sports betting', desc: 'Why app and in-play betting speed up losses, and how to slow down.', group: 'Self-help tools', url: 'https://www.ncpgambling.org/responsible-gambling/safer-sports-betting/', topics: ['sports'] },

  // Understand
  { source: 'HelpGuide.org', title: 'How gambling hooks the brain, and how to break the cycle', desc: 'Signs, triggers and recovery steps in plain language.', group: 'Understand', url: 'https://www.helpguide.org/mental-health/addiction/gambling-addiction-and-problem-gambling' },
  { source: 'NHS (UK)', title: 'Help for problems with gambling', desc: 'Warning signs, self-help steps and where to find treatment.', group: 'Understand', url: 'https://www.nhs.uk/live-well/addiction-support/gambling-addiction/' },
  { source: 'Mayo Clinic', title: 'Compulsive gambling: symptoms and causes', desc: 'A clear medical overview of how it develops and who is at risk.', group: 'Understand', url: 'https://www.mayoclinic.org/diseases-conditions/compulsive-gambling/symptoms-causes/syc-20355178' },
  { source: 'GambleAware', title: 'Free advice and a quick self-check', desc: 'Check how gambling is affecting you, with practical safer-gambling advice.', group: 'Understand', url: 'https://www.gambleaware.org/' },
];
