// Keyword check for gambling apps that aren't in the fixed catalog.
// Most PH gambling apps are APK downloads whose package names can't be known
// in advance, so we look at the app's name and package instead. A match is only
// a suspicion: the user confirms or dismisses it (see gamblingDetection.service).

// A word counts when it STARTS a token ("bet365", "betso88", "sabong_live"),
// so "alphabet" or "abet" don't match. Tokens split on anything not a letter
// or digit, plus camelCase ("ArenaPlus" -> arena, plus).
const KEYWORDS = [
  'bet', 'betting', 'casino', 'sabong', 'esabong', 'slot', 'slots', 'poker',
  'tongits', 'pusoy', 'baccarat', 'roulette', 'jackpot', 'lotto', 'lottery',
  'bingo', 'jili', 'okbet', 'sportsbook', 'pagcor', 'perya', 'colorgame',
  'bingoplus', 'arenaplus', 'philwin', 'phwin', 'panalo', 'sw888', '747',
  'mwplay',
];

// Longest first, so "betting" wins over "bet".
const BY_LENGTH = [...KEYWORDS].sort((a, b) => b.length - a.length);

// Words that start with a keyword but aren't gambling.
const NOT_GAMBLING = ['better', 'beta', 'between', 'betty', 'sloth'];

function tokens(text: string): string[] {
  return text
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

// The keyword that flagged the app, or null.
export function gamblingKeyword(pkg: string, label: string): string | null {
  // Also the whole name squashed together, so "Arena Plus" / "ArenaPlus" -> arenaplus.
  const squashed = label.toLowerCase().replace(/[^a-z0-9]/g, '');
  for (const t of [squashed, ...tokens(label), ...tokens(pkg)]) {
    if (NOT_GAMBLING.some((w) => t.startsWith(w))) continue;
    const k = BY_LENGTH.find((kw) => t.startsWith(kw));
    if (k) return k;
  }
  return null;
}
