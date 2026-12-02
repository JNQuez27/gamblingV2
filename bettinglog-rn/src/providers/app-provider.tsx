import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AuthProvider, useAuth } from '@/providers/auth-provider';
import * as outbox from '@/services/outbox';
import { saveSnapshot, loadSnapshot } from '@/services/offlineCache';

import type { DiaryEntriesByDate, DiaryEntry } from '@/types/diary';
import type { SpendingSummary } from '@/types/spending';
import type { AssessmentScore, ReadinessStage, MoralReasoningLevel, TBPStep } from '@/types/psychology';
import type { GamblingUsageLog, RankedApp, UsageBand } from '@/types/usage';
import type { InfluenceResult } from '@/types/influence';

import * as diaryService from '@/services/diary.service';
import * as spendingService from '@/services/spending.service';
import * as usageService from '@/services/usage.service';
import * as assessmentService from '@/services/assessment.service';
import * as tbpService from '@/services/tbp.service';
import * as streakService from '@/services/streak.service';
import * as checkinService from '@/services/checkin.service';
import * as activityService from '@/services/activity.service';
import * as influenceService from '@/services/influence.service';
import { getTheoryProfile } from '@/services/auth.service';
import { startMonitoring, stopMonitoring, detachMonitoring, drainPendingDetections } from '@/services/gamblingDetection.service';

import { buildSpendingSummary, weeklySpendByDay } from '@/utils/spendingEngine';
import { rankApps } from '@/utils/ranking';
import { averageOpensPerDay, classifyUsage } from '@/utils/thresholdEngine';
import { defaultTBPSteps } from '@/utils/tbpTemplates';
import { scorePGSI } from '@/utils/scoring';
import { computeInfluence } from '@/utils/influence';

const spendResetKey = (userId: string) => `spend-reset-at:${userId}`;
import { todayKey, daysBetween, weekStartKey } from '@/utils/date';
import { SEED_IDS } from '@/constants/seedIds';

// The whole app's feature state and the actions that change it. Screens read
// this through hooks - they never call services or Supabase directly.
interface AppContextValue {
  isLoading: boolean;
  isOffline: boolean;

  // Theory-driven profile
  readinessStage: ReadinessStage;
  moralReasoningLevel: MoralReasoningLevel;

  // Streak
  streak: number;
  streakMarked: boolean;
  markStreak: (clean: boolean) => Promise<void>;

  // Diary
  diaryEntries: DiaryEntriesByDate;
  addDiaryEntry: (mood: string, note: string) => Promise<void>;

  // Spending
  spendingLimit: number;
  currentSpend: number;
  spendingSummary: SpendingSummary | null;
  weeklySpendBars: number[];          // ₱ per day, Mon..Sun of the current week
  updateSpendingLimit: (limit: number) => Promise<void>;
  resetSpending: () => Promise<void>;
  logSpend: (amount: number, note?: string) => Promise<void>;

  // Gambling usage
  topGamblingApps: RankedApp[];
  usageBand: UsageBand;               // Law-of-Exercise band over the last 7 days
  usageLogs: GamblingUsageLog[];      // raw open events (visit history)
  logGamblingOpen: (appName: string, at?: number) => Promise<void>;

  // App influence (README §10.4) - first tracked week vs now; null until
  // there is at least one full week of history to compare against.
  influence: InfluenceResult | null;

  // Assessments
  assessmentResults: AssessmentScore[];
  latestAssessment: AssessmentScore | undefined;
  submitPGSI: (pointValues: number[], isBaseline?: boolean) => Promise<void>;

  // Weekly check-in
  weeklyCheckinDue: boolean;
  latestK10: { score: number; date: string } | null; // newest distress check-in
  k10History: { score: number; date: string }[];      // all check-ins, newest first

  // Visualized wagers ("What's the bet really worth?"), all time.
  visualizedWagers: { amount: number; createdAt: string }[];
  logVisualizedWager: (amount: number) => Promise<void>;
  submitWeeklyCheckin: (responses: Record<string, number>, score: number) => Promise<void>;

  // TBP - the plan belongs to the user: they can seed the suggested steps,
  // add their own, change status, or remove steps entirely.
  theoreticalBehaviorPlan: TBPStep[];
  startBehaviorPlan: () => Promise<void>;
  setTBPStepStatus: (id: string, status: TBPStep['status']) => Promise<void>;
  addBehaviorStep: (title: string, description?: string) => Promise<void>;
  removeBehaviorStep: (id: string) => Promise<void>;
  clearBehaviorPlan: () => Promise<void>;

  refresh: () => Promise<void>;
}

const defaults: AppContextValue = {
  isLoading: true,
  isOffline: false,
  readinessStage: 'contemplation',
  moralReasoningLevel: 'pre-conventional',
  streak: 0,
  streakMarked: false,
  markStreak: async () => {},
  diaryEntries: {},
  addDiaryEntry: async () => {},
  spendingLimit: 0,
  currentSpend: 0,
  spendingSummary: null,
  weeklySpendBars: Array(7).fill(0),
  updateSpendingLimit: async () => {},
  resetSpending: async () => {},
  logSpend: async () => {},
  topGamblingApps: [],
  usageBand: 'controlled',
  usageLogs: [],
  logGamblingOpen: async () => {},
  influence: null,
  assessmentResults: [],
  latestAssessment: undefined,
  submitPGSI: async () => {},
  weeklyCheckinDue: false,
  latestK10: null,
  k10History: [],
  visualizedWagers: [],
  logVisualizedWager: async () => {},
  submitWeeklyCheckin: async () => {},
  theoreticalBehaviorPlan: [],
  startBehaviorPlan: async () => {},
  setTBPStepStatus: async () => {},
  addBehaviorStep: async () => {},
  removeBehaviorStep: async () => {},
  clearBehaviorPlan: async () => {},
  refresh: async () => {},
};

const AppContext = createContext<AppContextValue>(defaults);

function groupByDate(entries: DiaryEntry[]): DiaryEntriesByDate {
  const grouped: DiaryEntriesByDate = {};
  for (const entry of entries) {
    (grouped[entry.date] ??= []).push(entry);
  }
  return grouped;
}

// A dropped/absent connection surfaces from fetch as these messages. We treat
// them as "offline" (queue the write, show optimistic state) rather than a real
// error (which must still surface, e.g. an RLS rejection).
function isOfflineError(e: unknown): boolean {
  const msg = ((e as { message?: string })?.message ?? '').toString();
  return /network request failed|failed to fetch|network error|timed? ?out|unable to resolve host|connection|Load failed/i.test(msg);
}

// The exact display state the provider shows. Cached per user so the app is
// fully viewable offline, and hydrated verbatim (no network, no re-derivation).
interface Snapshot {
  diaryEntries: DiaryEntriesByDate;
  spendingLimit: number;
  spendingSummary: SpendingSummary | null;
  currentSpend: number;
  weeklySpendBars: number[];
  topGamblingApps: RankedApp[];
  usageBand: UsageBand;
  usageLogs: GamblingUsageLog[];
  influence: InfluenceResult | null;
  assessmentResults: AssessmentScore[];
  theoreticalBehaviorPlan: TBPStep[];
  streak: number;
  streakMarked: boolean;
  weeklyCheckinDue: boolean;
  k10History: { score: number; date: string }[];
  visualizedWagers: { amount: number; createdAt: string }[];
  readinessStage: ReadinessStage;
  moralReasoningLevel: MoralReasoningLevel;
}

// Inner provider - assumes AuthProvider is already above it in the tree.
const AppStateProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user } = useAuth();

  const [isLoading, setIsLoading] = useState(true);
  const [isOffline, setIsOffline] = useState(false);
  const [diaryEntries, setDiaryEntries] = useState<DiaryEntriesByDate>({});
  const [spendingLimit, setSpendingLimit] = useState(0);
  const [spendingSummary, setSpendingSummary] = useState<SpendingSummary | null>(null);
  const [currentSpend, setCurrentSpend] = useState(0);
  const [weeklySpendBars, setWeeklySpendBars] = useState<number[]>(Array(7).fill(0));
  const [topGamblingApps, setTopGamblingApps] = useState<RankedApp[]>([]);
  const [usageBand, setUsageBand] = useState<UsageBand>('controlled');
  const [usageLogs, setUsageLogs] = useState<GamblingUsageLog[]>([]);
  const [influence, setInfluence] = useState<InfluenceResult | null>(null);
  const [assessmentResults, setAssessmentResults] = useState<AssessmentScore[]>([]);
  const [theoreticalBehaviorPlan, setTheoreticalBehaviorPlan] = useState<TBPStep[]>([]);
  const [streak, setStreak] = useState(0);
  const [streakMarked, setStreakMarked] = useState(false);
  const [weeklyCheckinDue, setWeeklyCheckinDue] = useState(false);
  const [k10History, setK10History] = useState<{ score: number; date: string }[]>([]);
  const [visualizedWagers, setVisualizedWagers] = useState<{ amount: number; createdAt: string }[]>([]);
  const [readinessStage, setReadinessStage] = useState<ReadinessStage>('contemplation');
  const [moralReasoningLevel, setMoralReasoningLevel] =
    useState<MoralReasoningLevel>('pre-conventional');

  // Live accessors for the detection pipeline: startMonitoring captures the
  // context once, so we hand it refs (kept fresh below) rather than stale
  // snapshots, so a nudge always uses the user's current numbers.
  const spendingSummaryRef = useRef<SpendingSummary | null>(null);
  const streakRef = useRef(0);
  // Once we've shown any data (cache or fetch), later refreshes update in place
  // rather than flipping the whole app back to the launch spinner.
  const hasLoadedRef = useRef(false);
  useEffect(() => { spendingSummaryRef.current = spendingSummary; }, [spendingSummary]);
  useEffect(() => { streakRef.current = streak; }, [streak]);

  // Pull everything the signed-in user needs from the backend and assemble the
  // display snapshot. Throws if the network is unavailable - the caller then
  // falls back to the cached snapshot so the app stays fully viewable offline.
  const fetchSnapshot = async (userId: string): Promise<Snapshot> => {
    const [entries, limit, logs, usage, assessments, steps, streakState, checkins, theory, wagers] =
      await Promise.all([
        diaryService.getDiaryEntries(),
        spendingService.getSpendingLimit(),
        spendingService.getSpendingLogs(),
        usageService.getUsageLogs(),
        assessmentService.getAssessments(),
        tbpService.getTBPSteps(),
        streakService.getStreak(),
        checkinService.getWeeklyCheckins(), // newest week first
        getTheoryProfile(),
        // Table from migration 0013; until it's applied, just show none.
        activityService.getVisualizedWagers().catch(() => []),
      ]);

    const limitAmount = limit?.limitAmount ?? 0;
    // "Reset limit" starts the spent total from zero; logs are kept in the DB.
    const resetAt = Number(await AsyncStorage.getItem(spendResetKey(userId)).catch(() => null)) || 0;
    const sinceReset = resetAt ? logs.filter((l) => new Date(l.loggedAt).getTime() >= resetAt) : logs;
    const summary = buildSpendingSummary(limitAmount, sinceReset, limit?.currency ?? 'PHP');

    // Law of Exercise: how reinforced is the opening habit right now?
    // Average opens/day over the trailing 7 days (by current date).
    const today = todayKey();
    const last7 = usage.filter(
      (u) => daysBetween(u.loggedDate, today) >= 0 && daysBetween(u.loggedDate, today) < 7,
    );
    const totalOpens = last7.reduce((sum, u) => sum + u.openCount, 0);

    const weekBars = weeklySpendByDay(sinceReset);

    // §10.4 - stock this week's metrics in influence_snapshots, then compare
    // the first tracked week against now. A failure here (offline, migration
    // not applied) must never break the refresh - the card just shows its
    // "building your baseline" state.
    let influenceResult: InfluenceResult | null = null;
    try {
      const weekStart = weekStartKey();
      const currentWeekOpens = usage
        .filter((u) => {
          const offset = daysBetween(weekStart, u.loggedDate);
          return offset >= 0 && offset < 7;
        })
        .reduce((sum, u) => sum + u.openCount, 0);
      const currentWeekSpend = weekBars.reduce((sum, v) => sum + v, 0);
      const latestPgsi = assessments[0]?.totalScore ?? null;

      await influenceService.upsertInfluenceSnapshot(
        userId, weekStart, latestPgsi, currentWeekSpend, currentWeekOpens,
      );
      const snapshots = await influenceService.getInfluenceSnapshots();
      const firstWeek = snapshots[0];
      if (firstWeek && firstWeek.snapshotDate < weekStart) {
        influenceResult = computeInfluence(firstWeek, {
          pgsiScore: latestPgsi,
          weeklySpend: currentWeekSpend,
          weeklyOpenCount: currentWeekOpens,
        });
      }
    } catch {
      // snapshot unavailable - leave influence null
    }

    return {
      diaryEntries: groupByDate(entries),
      spendingLimit: limitAmount,
      spendingSummary: summary,
      currentSpend: summary.current,
      weeklySpendBars: weekBars,
      topGamblingApps: rankApps(usage),
      usageBand: classifyUsage(averageOpensPerDay(totalOpens, 7)),
      usageLogs: usage,
      influence: influenceResult,
      assessmentResults: assessments,
      theoreticalBehaviorPlan: steps,
      streak: streakState.currentCount,
      streakMarked: streakState.markedToday,
      weeklyCheckinDue: checkins[0]?.weekStart !== weekStartKey(),
      k10History: checkins.map((c) => ({ score: c.summaryScore, date: c.createdAt })),
      visualizedWagers: wagers,
      readinessStage: (theory?.readinessStage as ReadinessStage) ?? 'contemplation',
      moralReasoningLevel: (theory?.moralReasoningLevel as MoralReasoningLevel) ?? 'pre-conventional',
    };
  };

  // Push the snapshot into React state (used for both a fresh fetch and an
  // offline cache hydrate).
  const applySnapshot = (s: Snapshot) => {
    setDiaryEntries(s.diaryEntries);
    setSpendingLimit(s.spendingLimit);
    setSpendingSummary(s.spendingSummary);
    setCurrentSpend(s.currentSpend);
    setWeeklySpendBars(s.weeklySpendBars);
    setTopGamblingApps(s.topGamblingApps);
    setUsageBand(s.usageBand);
    setUsageLogs(s.usageLogs);
    setInfluence(s.influence);
    setAssessmentResults(s.assessmentResults);
    setTheoreticalBehaviorPlan(s.theoreticalBehaviorPlan);
    setStreak(s.streak);
    setStreakMarked(s.streakMarked);
    setWeeklyCheckinDue(s.weeklyCheckinDue);
    setK10History(s.k10History ?? []); // older cached snapshots lack it
    setVisualizedWagers(s.visualizedWagers ?? []);
    setReadinessStage(s.readinessStage);
    setMoralReasoningLevel(s.moralReasoningLevel);
  };

  // Replay one queued offline write against the backend. Throws on failure so
  // the outbox stops and retries later (see outbox.flush).
  const replay = async (op: outbox.OutboxOp) => {
    const p = op.payload as Record<string, any>;
    switch (op.type) {
      case 'diary.add':
        await diaryService.addDiaryEntry(p.userId, p.mood, p.note, p.date); break;
      case 'streak.mark':
        await streakService.markStreakDay(p.userId, p.clean); break;
      case 'spend.log':
        await spendingService.logSpend(p.userId, p.amount, p.note); break;
      case 'spend.limit':
        await spendingService.setSpendingLimit(p.userId, { limitAmount: p.limitAmount, period: 'monthly', currency: 'PHP' }); break;
      case 'usage.open':
        await usageService.logGamblingOpen(p.userId, p.appName, p.date, 0, p.createdAt); break;
      case 'wager.visualize':
        await activityService.logVisualizedWager(p.userId, p.amount, p.at); break;
      case 'checkin.submit':
        await checkinService.submitWeeklyCheckin(p.userId, p.responses, p.score); break;
      case 'pgsi.submit':
        await assessmentService.submitAssessment(p.userId, SEED_IDS.pgsiInstrument, p.totalScore, p.riskLevel, p.category, p.isBaseline, p.items); break;
      default:
        break; // unknown op type - treat as done so it doesn't wedge the queue
    }
  };

  // Try to sync any queued offline writes. Safe to call anytime: no-op when the
  // queue is empty, and stops quietly if still offline.
  const flushOutbox = () => outbox.flush(replay);

  // Load everything the signed-in user needs. Flushes pending offline writes
  // first, fetches fresh data, and caches it; if the fetch fails (offline), the
  // last cached snapshot is shown instead so the app never comes up empty.
  const refresh = async () => {
    if (!user) return;
    if (!hasLoadedRef.current) setIsLoading(true); // only spin on the very first load
    try {
      await flushOutbox();
      const snap = await fetchSnapshot(user.id);
      applySnapshot(snap);
      void saveSnapshot(user.id, snap);
      setIsOffline(false);
    } catch (e) {
      if (isOfflineError(e)) setIsOffline(true);
      const cached = await loadSnapshot<Snapshot>(user.id);
      if (cached) applySnapshot(cached);
    } finally {
      hasLoadedRef.current = true;
      setIsLoading(false);
    }
  };

  useEffect(() => {
    hasLoadedRef.current = false;
    if (!user) {
      setIsLoading(false);
      return;
    }
    let cancelled = false;
    (async () => {
      // Show the last cached snapshot immediately so the app opens instantly
      // (even offline), then refresh from the network in the background.
      const cached = await loadSnapshot<Snapshot>(user.id);
      if (cached && !cancelled) {
        applySnapshot(cached);
        hasLoadedRef.current = true;
        setIsLoading(false);
      }
      if (!cancelled) await refresh();
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  // Start the gambling-detection pipeline once the user is authenticated, and
  // tear it down on sign-out / unmount. Degrades gracefully with no native
  // module present (Expo Go) - the service logs "foreground-assist mode".
  useEffect(() => {
    if (!user) return;
    startMonitoring({
      userId: user.id,
      getSpendingSummary: () => spendingSummaryRef.current,
      getStreak: () => streakRef.current,
      logOpen: (name, at) => logOpenRef.current(name, at),
    });
    return () => detachMonitoring(); // app closing: protection keeps running natively
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  // Signed out (was signed in, now not): stop the native protection services.
  const hadUser = useRef(false);
  useEffect(() => {
    if (hadUser.current && !user) stopMonitoring();
    hadUser.current = !!user;
  }, [user]);

  // Auto-sync: whenever the app returns to the foreground, push any writes that
  // were queued while offline and pull fresh data. refresh() flushes the outbox
  // first, so coming back online (or just reopening the app) syncs everything.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      // Log anything the native monitor caught while the app was closed, then sync.
      if (state === 'active' && user) drainPendingDetections().finally(() => refresh());
    });
    return () => sub.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  // Lightweight connectivity probe so the offline banner reacts even when the
  // user is just sitting on a screen. Any HTTP response (even 401) = reachable;
  // a rejected fetch (no network) = offline. Runs while the app is foregrounded.
  useEffect(() => {
    let alive = true;
    const url = (process.env.EXPO_PUBLIC_SUPABASE_URL ?? '') + '/auth/v1/health';
    const probe = async () => {
      if (!process.env.EXPO_PUBLIC_SUPABASE_URL) return;
      try {
        const ctrl = new AbortController();
        const t = setTimeout(() => ctrl.abort(), 4000);
        await fetch(url, { method: 'GET', signal: ctrl.signal });
        clearTimeout(t);
        if (alive) setIsOffline(false);
      } catch {
        if (alive) setIsOffline(true);
      }
    };
    // Battery: the 8 s timer only exists while the app is on screen.
    let id: ReturnType<typeof setInterval> | null = null;
    const startTimer = () => {
      if (id) clearInterval(id);
      probe();
      id = setInterval(probe, 8000);
    };
    const stopTimer = () => {
      if (id) clearInterval(id);
      id = null;
    };
    if (AppState.currentState === 'active') startTimer();
    const sub = AppState.addEventListener('change', (st) => {
      if (st === 'active') startTimer();
      else stopTimer();
    });
    return () => {
      alive = false;
      stopTimer();
      sub.remove();
    };
  }, []);

  const addDiaryEntry = async (mood: string, note: string) => {
    if (!user) return;
    const date = todayKey();
    try {
      await diaryService.addDiaryEntry(user.id, mood, note, date);
      await refresh();
    } catch (e) {
      if (!isOfflineError(e)) throw e;
      await outbox.enqueue('diary.add', { userId: user.id, mood, note, date });
      // Optimistic: show the entry now; it syncs to the server when back online.
      const entry: DiaryEntry = { id: `local-${Date.now()}`, mood, note, date, createdAt: new Date().toISOString() };
      setDiaryEntries((prev) => ({ ...prev, [date]: [...(prev[date] ?? []), entry] }));
    }
  };

  const updateSpendingLimit = async (limit: number) => {
    if (!user) return;
    try {
      await spendingService.setSpendingLimit(user.id, { limitAmount: limit, period: 'monthly', currency: 'PHP' });
      await refresh();
    } catch (e) {
      if (!isOfflineError(e)) throw e;
      await outbox.enqueue('spend.limit', { userId: user.id, limitAmount: limit });
      setSpendingLimit(limit);
      // Keep the recorded spend; just reflect the new limit until the next sync.
      setSpendingSummary((prev) => (prev ? { ...prev, limit } : prev));
    }
  };

  // Clears the limit and restarts the spent total (and its "could have been")
  // from now. Spending logs stay in the database for the study.
  // ponytail: reset point is per device (AsyncStorage); move to spending_limits if it must sync across phones.
  const resetSpending = async () => {
    if (!user) return;
    await AsyncStorage.setItem(spendResetKey(user.id), String(Date.now()));
    setCurrentSpend(0);
    setSpendingSummary(buildSpendingSummary(0, [], 'PHP'));
    setWeeklySpendBars(weeklySpendByDay([]));
    await updateSpendingLimit(0);
  };

  const logSpend = async (amount: number, note?: string) => {
    if (!user) return;
    try {
      await spendingService.logSpend(user.id, amount, note);
      await refresh();
    } catch (e) {
      if (!isOfflineError(e)) throw e;
      await outbox.enqueue('spend.log', { userId: user.id, amount, note });
      setCurrentSpend((prev) => prev + amount);
    }
  };

  // `at` = when it happened (epoch ms) for detections logged after the fact;
  // defaults to now. Offline → queued in the outbox, never lost.
  const logGamblingOpen = async (appName: string, at?: number) => {
    if (!user) return;
    const when = at ? new Date(at) : new Date();
    const date = todayKey(when);
    const createdAt = at ? when.toISOString() : undefined;
    try {
      await usageService.logGamblingOpen(user.id, appName, date, 0, createdAt);
      await refresh();
    } catch (e) {
      if (!isOfflineError(e)) throw e;
      await outbox.enqueue('usage.open', { userId: user.id, appName, date, createdAt });
    }
  };
  const logOpenRef = useRef(logGamblingOpen);
  logOpenRef.current = logGamblingOpen;

  // Persist today's outcome: clean extends the streak, a slip resets it.
  const markStreak = async (clean: boolean) => {
    if (!user) return;
    try {
      const state = await streakService.markStreakDay(user.id, clean);
      setStreak(state.currentCount);
      setStreakMarked(true);
    } catch (e) {
      if (!isOfflineError(e)) throw e;
      await outbox.enqueue('streak.mark', { userId: user.id, clean });
      setStreak((prev) => (clean ? prev + 1 : 0));
      setStreakMarked(true);
    }
  };

  // Save an amount checked in "What's the bet really worth?" (queued offline).
  const logVisualizedWager = async (amount: number) => {
    if (!user || amount <= 0) return;
    const at = new Date().toISOString();
    setVisualizedWagers((prev) => [...prev, { amount, createdAt: at }]);
    try {
      await activityService.logVisualizedWager(user.id, amount, at);
    } catch (e) {
      if (!isOfflineError(e)) return; // e.g. table not migrated yet - keep it local only
      await outbox.enqueue('wager.visualize', { userId: user.id, amount, at });
    }
  };

  const submitWeeklyCheckin = async (responses: Record<string, number>, score: number) => {
    if (!user) return;
    try {
      await checkinService.submitWeeklyCheckin(user.id, responses, score);
    } catch (e) {
      if (!isOfflineError(e)) throw e;
      await outbox.enqueue('checkin.submit', { userId: user.id, responses, score });
    }
    setWeeklyCheckinDue(false);
    setK10History((prev) => [{ score, date: new Date().toISOString() }, ...prev]);
  };

  // Score and persist a full 9-item PGSI run (per-item responses included).
  const submitPGSI = async (pointValues: number[], isBaseline = false) => {
    if (!user) return;
    const result = scorePGSI(pointValues);
    const items = pointValues.map((value, i) => ({ itemId: SEED_IDS.pgsiItems[i], value }));
    try {
      await assessmentService.submitAssessment(
        user.id, SEED_IDS.pgsiInstrument, result.totalScore, result.riskLevel, result.category, isBaseline, items,
      );
      setAssessmentResults(await assessmentService.getAssessments());
    } catch (e) {
      if (!isOfflineError(e)) throw e;
      await outbox.enqueue('pgsi.submit', {
        userId: user.id, totalScore: result.totalScore, riskLevel: result.riskLevel,
        category: result.category, isBaseline, items,
      });
      // Optimistic: newest first, so screens read this as the latest score.
      const optimistic: AssessmentScore = {
        id: `local-${Date.now()}`,
        instrumentName: 'PGSI',
        instrumentVersion: '1',
        totalScore: result.totalScore,
        riskLevel: result.riskLevel,
        category: result.category,
        isBaseline,
        completedAt: new Date().toISOString(),
      };
      setAssessmentResults((prev) => [optimistic, ...prev]);
    }
  };

  // Seed the default TPB-based plan (stage-appropriate) when none exists yet.
  const startBehaviorPlan = async () => {
    if (!user) return;
    for (const step of defaultTBPSteps(readinessStage)) {
      await tbpService.addTBPStep(user.id, step);
    }
    setTheoreticalBehaviorPlan(await tbpService.getTBPSteps());
  };

  const setTBPStepStatus = async (id: string, status: TBPStep['status']) => {
    await tbpService.updateTBPStepStatus(id, status);
    setTheoreticalBehaviorPlan(await tbpService.getTBPSteps());
  };

  const addBehaviorStep = async (title: string, description = '') => {
    if (!user) return;
    await tbpService.addTBPStep(user.id, {
      stepNumber: theoreticalBehaviorPlan.length + 1,
      title,
      description,
      status: 'pending',
    });
    setTheoreticalBehaviorPlan(await tbpService.getTBPSteps());
  };

  const removeBehaviorStep = async (id: string) => {
    await tbpService.removeTBPStep(id);
    setTheoreticalBehaviorPlan(await tbpService.getTBPSteps());
  };

  const clearBehaviorPlan = async () => {
    if (!user) return;
    await tbpService.clearTBPSteps(user.id);
    setTheoreticalBehaviorPlan([]);
  };

  const value: AppContextValue = {
    isLoading,
    isOffline,
    readinessStage,
    moralReasoningLevel,
    streak,
    streakMarked,
    markStreak,
    diaryEntries,
    addDiaryEntry,
    spendingLimit,
    currentSpend,
    spendingSummary,
    weeklySpendBars,
    updateSpendingLimit,
    resetSpending,
    logSpend,
    topGamblingApps,
    usageBand,
    usageLogs,
    logGamblingOpen,
    influence,
    assessmentResults,
    latestAssessment: assessmentResults[0],
    submitPGSI,
    weeklyCheckinDue,
    latestK10: k10History[0] ?? null,
    k10History,
    visualizedWagers,
    logVisualizedWager,
    submitWeeklyCheckin,
    theoreticalBehaviorPlan,
    startBehaviorPlan,
    setTBPStepStatus,
    addBehaviorStep,
    removeBehaviorStep,
    clearBehaviorPlan,
    refresh,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
};

// Public provider: wraps auth around app state so both are available app-wide.
const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <AuthProvider>
    <AppStateProvider>{children}</AppStateProvider>
  </AuthProvider>
);

export const useAppContext = () => useContext(AppContext);
export default AppProvider;
