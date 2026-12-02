import { clockTime, shortMonthDay, weekdayMonthDay } from './date';

describe('manual date formatters', () => {
  it('formats clock times like en-PH', () => {
    expect(clockTime(new Date(2026, 6, 9, 0, 5))).toBe('12:05 AM');
    expect(clockTime(new Date(2026, 6, 9, 9, 41))).toBe('9:41 AM');
    expect(clockTime(new Date(2026, 6, 9, 12, 0))).toBe('12:00 PM');
    expect(clockTime(new Date(2026, 6, 9, 23, 59))).toBe('11:59 PM');
  });
  it('formats day labels', () => {
    expect(shortMonthDay(new Date(2026, 6, 7))).toBe('Jul 7');
    expect(weekdayMonthDay(new Date(2026, 6, 8))).toBe('Wednesday, July 8');
  });
});
