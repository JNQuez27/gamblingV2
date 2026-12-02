import { useCallback, useEffect, useMemo, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useAppContext } from '@/hooks/useAppContext';
import { useAuth } from '@/hooks/useAuth';
import { isSlipNote } from '@/utils/diary';
import { computeMilestones, longestCleanRun, toggleFocus } from '@/utils/milestones';

// The user's focus picks, shared by every screen using the hook (Profile card
// and the All milestones screen) and saved per account on this phone.
let shared: { key: string; focus: string[] } | null = null;
const listeners = new Set<(f: string[]) => void>();
const publish = (key: string, focus: string[]) => {
  shared = { key, focus };
  listeners.forEach((l) => l(focus));
};

export function useMilestones() {
  const { user } = useAuth();
  const { streak, diaryEntries, assessmentResults, spendingSummary, theoreticalBehaviorPlan } = useAppContext();
  const storeKey = `milestone-focus:v1:${user?.id ?? 'anon'}`;
  const [focus, setFocus] = useState<string[]>(shared?.key === storeKey ? shared.focus : []);

  useEffect(() => {
    listeners.add(setFocus);
    if (shared?.key !== storeKey) {
      AsyncStorage.getItem(storeKey)
        .then((raw) => publish(storeKey, raw ? (JSON.parse(raw) as string[]) : []))
        .catch(() => publish(storeKey, []));
    }
    return () => {
      listeners.delete(setFocus);
    };
  }, [storeKey]);

  const milestones = useMemo(() => {
    const days = Object.entries(diaryEntries).map(([date, list]) => ({
      date,
      clean: !list.some((e) => isSlipNote(e.note)),
    }));
    return computeMilestones({
      bestStreak: Math.max(streak, longestCleanRun(days)),
      daysLogged: days.length,
      diaryEntries: Object.values(diaryEntries).reduce((n, list) => n + list.length, 0),
      honestSlipDays: days.filter((d) => !d.clean).length,
      assessments: assessmentResults.length,
      hasSpendingLimit: (spendingSummary?.limit ?? 0) > 0,
      underLimitThisMonth: !!spendingSummary && spendingSummary.limit > 0 && spendingSummary.current <= spendingSummary.limit,
      planStepsDone: theoreticalBehaviorPlan.filter((s) => s.status === 'completed').length,
    });
  }, [streak, diaryEntries, assessmentResults, spendingSummary, theoreticalBehaviorPlan]);

  // Returns false when the pick was refused (already at the focus limit).
  const toggle = useCallback(
    (id: string): boolean => {
      const next = toggleFocus(focus, id);
      if (next === focus) return false;
      publish(storeKey, next);
      AsyncStorage.setItem(storeKey, JSON.stringify(next)).catch(() => {});
      return true;
    },
    [focus, storeKey],
  );

  return { milestones, focus, toggle };
}
