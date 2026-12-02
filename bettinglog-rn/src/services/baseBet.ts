import AsyncStorage from '@react-native-async-storage/async-storage';

// The user's "base gambling amount": roughly what one sitting on a gambling
// app/site costs them, from two quick questions (how much per cash-in/bet x
// how many times per sitting). Nudges use it instead of a generic figure.
// Kept on this phone, like the monitoring prefs it belongs with.
export const BET_AMOUNTS = [
  { label: 'Under ₱100', value: 50 },
  { label: '₱100 - ₱500', value: 300 },
  { label: '₱500 - ₱1,000', value: 750 },
  { label: '₱1,000 - ₱5,000', value: 3000 },
  { label: 'Over ₱5,000', value: 7500 },
];
export const BET_TIMES = [
  { label: 'Once', value: 1 },
  { label: '2 - 3 times', value: 2.5 },
  { label: '4 - 5 times', value: 4.5 },
  { label: 'More than 5', value: 6 },
];

export interface BaseBet {
  amount: number; // per cash-in / bet
  times: number;  // cash-ins per sitting
}

export const baseAmount = (b: BaseBet) => Math.round(b.amount * b.times);

const KEY = 'base-bet-v1';

export async function getBaseBet(): Promise<BaseBet | null> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export async function setBaseBet(b: BaseBet): Promise<void> {
  await AsyncStorage.setItem(KEY, JSON.stringify(b));
}
