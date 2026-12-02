import { Colors } from './colors';

// One colour per mood, shared by the Home check-in, the diary composer and the
// Past Entries feed so a mood looks identical everywhere it appears. No pure
// red anywhere: "Struggling" uses amber, the app's warm "hard day" tone.
// "Low" / "Neutral" are legacy labels that may still exist on older entries.
export const MOOD_COLOR: Record<string, string> = {
  Great: '#e0913a',
  Good: Colors.secondaryDark,
  Okay: Colors.primaryDark,
  Struggling: '#c99a12',
  Tempted: '#9b6bd1',
  Low: '#c78a2a',
  Neutral: '#8494a8',
};

// Warm yellow used for a day the user gambled (journey map node, legend, chip).
// Replaces the old red so the screen reads as "hard day", not "danger".
export const SLIP = {
  fill: '#F6CD62',
  border: '#D9A21B',
  ink: '#6B4E00',
  label: '#A97B07',
  chipBg: 'rgba(246,205,98,0.22)',
  chipBorder: 'rgba(217,162,27,0.5)',
};
