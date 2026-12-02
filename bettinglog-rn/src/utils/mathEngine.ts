import type { SpendingSummary } from '@/types/spending';
import { REFERENCE_COSTS } from '@/constants/phPrices';

// Replaces motivational quotes with personal, numeric, opportunity-cost
// messages built from the user's own data. Every function here is pure and
// returns a plain string the notification/UI layer can display.
// PH reference costs live in constants/phPrices.ts (single source of truth,
// alongside the PAGCOR-anchored bet sizes).

export function peso(amount: number): string {
  return `₱${Math.round(amount).toLocaleString('en-PH')}`;
}

// "₱6,000 this month ≈ 1 month of groceries"
export function opportunityCost(amount: number): string {
  if (amount >= REFERENCE_COSTS.monthGroceries) {
    const months = (amount / REFERENCE_COSTS.monthGroceries).toFixed(1);
    return `${peso(amount)} ≈ ${months} month(s) of groceries`;
  }
  const rides = Math.floor(amount / REFERENCE_COSTS.jeepneyFare);
  return `${peso(amount)} ≈ ${rides} jeepney rides`;
}

// "You're at 85% of your ₱5,000 limit - ₱750 left."
export function limitProximity(summary: SpendingSummary): string {
  if (summary.isOverLimit) {
    return `You're ${peso(summary.current - summary.limit)} over your ${peso(summary.limit)} limit.`;
  }
  return `You're at ${summary.percentUsed}% of your ${peso(summary.limit)} limit - ${peso(summary.remaining)} left.`;
}

