import { gamblingKeyword } from './gamblingKeywords';

describe('gamblingKeyword', () => {
  it('flags gambling apps by name or package', () => {
    expect(gamblingKeyword('ph.bingoplus.android', 'BingoPlus')).toBe('bingoplus');
    expect(gamblingKeyword('com.digiplus.arena', 'ArenaPlus')).toBe('arenaplus');
    expect(gamblingKeyword('com.okbet.ph', 'OKBET')).toBe('okbet');
    expect(gamblingKeyword('com.x.y', 'Bet365 Sports')).toBe('bet');
    expect(gamblingKeyword('com.sw888.app', 'Live Sabong')).toBe('sabong');
    expect(gamblingKeyword('com.games.tongits', 'Tongits Go')).toBe('tongits');
    expect(gamblingKeyword('com.casino.slots777', 'Royal')).toBe('casino');
  });
  it('ignores ordinary apps and near-miss words', () => {
    expect(gamblingKeyword('com.google.android.youtube', 'YouTube')).toBeNull();
    expect(gamblingKeyword('com.betterhelp.app', 'BetterHelp')).toBeNull();
    expect(gamblingKeyword('com.alphabet.app', 'Alphabet')).toBeNull();
    expect(gamblingKeyword('com.android.chrome', 'Chrome')).toBeNull();
    expect(gamblingKeyword('com.bettinglog.app', 'BettingLog')).toBe('betting'); // own app is excluded natively
  });
});
