import { Platform } from 'react-native';

export const Colors = {
  primary: '#5b9bd5',
  primaryDark: '#3a7dbf',
  primaryLight: '#bfdbfe',
  secondary: '#7ab89a',
  secondaryDark: '#4f9a74',
  secondaryLight: '#bbf7d0',
  accent: '#e8b86d',
  bg: '#f0f4f8',
  bgCard: '#ffffff',
  text: '#2d3748',
  textMuted: '#718096',
  textLight: '#a0aec0',
  border: '#e2e8f0',
  warningBg: '#fffbeb',
  warningBorder: '#fde68a',
  warningCritical: '#fca5a5',
  white: '#ffffff',
  black: '#111111',

  // Soft blue→green wash used behind every screen header. Kept here so all
  // screens share one source of truth instead of repeating the hex triplet.
  headerGradient: ['#e8f4fd', '#d4eaf7', '#c8e8e0'],
} as const;

// Serif face for handwritten-style diary text.
export const SERIF = Platform.OS === 'ios' ? 'Georgia' : 'serif';
