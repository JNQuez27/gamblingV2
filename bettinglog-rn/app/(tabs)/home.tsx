import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  TextInput,
  StyleSheet,
  Image,
  Modal,
  Pressable,
  Animated,
  LayoutAnimation,
  useWindowDimensions,
  type NativeSyntheticEvent,
  type NativeScrollEvent,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter, useFocusEffect, type Href } from 'expo-router';
import { useDialog } from '@/components/ui/DialogProvider';
import { getMonitorPrefs, scanInstalledApps, confirmFlaggedApp } from '@/services/gamblingDetection.service';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Path } from 'react-native-svg';
import { Colors } from '@/constants/colors';
import { peso, limitProximity } from '@/utils/mathEngine';
import { PAGCOR_REFERENCE_BETS } from '@/constants/phPrices';
import { priceItemIcon, describeSources } from '@/constants/priceItems';
import { usePrices, type LocalPrice } from '@/hooks/usePrices';
import PlacePicker from '@/components/ui/PlacePicker';
import { useAppContext } from '@/hooks/useAppContext';
import { useAuth } from '@/hooks/useAuth';
import { todayKey, daysBetween } from '@/utils/date';
import type { GamblingUsageLog } from '@/types/usage';
import { isSlipNote } from '@/utils/diary';
import MoodPicker, { MOODS } from '@/components/ui/MoodPicker';
import GooeyDots from '@/components/ui/GooeyDots';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { MOOD_COLOR } from '@/constants/moods';
import { useGamblingLogos } from '@/hooks/useGamblingLogos';
import {
  IconFlame,
  IconBookOpen,
  IconTarget,
  IconActivity,
  IconClipboard,
  IconCheck,
  IconBulb,
  IconMoon,
  IconLeaf,
  IconHelpCircle,
  IconHeart,
  IconClock,
  IconBell,
  IconPencil,
  IconCart,
  IconSunrise,
  IconMapPin,
  IconChevronRight,
} from '@/components/ui/icons';

// Soft coloured backgrounds for the swipeable Reality Check slide cards,
// cycled by index. Each pairs a tint with a matching icon/label accent.
const REALITY_TINTS = [
  { bg: '#fff4e0', accent: '#c78a2a' },
  { bg: '#eaf5ef', accent: Colors.secondaryDark },
  { bg: '#eef4fb', accent: Colors.primaryDark },
  { bg: '#f3eefb', accent: '#8b63c9' },
  { bg: '#e6f5f3', accent: '#2f8f84' },
];

// Reality Check carousel. Two research-backed card types, alternating:
// - ASK YOURSELF: self-appraisal questions, which gamblers remember and act on
//   more than plain information (Monaghan & Blaszczynski).
// - MYTH vs FACT: corrects common gambling distortions (gambler's fallacy,
//   illusion of control, near-misses, chasing).
// Firm but never blaming - shame-based messaging deters help-seeking.
// Content is money-first and in plain words: what a bet costs in everyday
// things, and that lost money has no guarantee of coming back. Cards that
// quote a price take it from the user's local prices (usePrices) at render.
const ASK = { label: 'ASK YOURSELF', Icon: IconHelpCircle };
const MYTH = { label: 'MYTH vs FACT', Icon: IconBulb };
const LOVE = { label: 'LOVE NOTE', Icon: IconHeart };
const SMALL_BET = PAGCOR_REFERENCE_BETS.lottoTicket;
type PriceLookup = (key: string) => LocalPrice | undefined;
const peso0 = (n?: number) => `₱${Math.round(n ?? 0)}`;
const inPlace = (p?: LocalPrice) => (p && p.areaName !== 'Philippines' ? ` in ${p.areaName}` : '');
const REALITY_CHECKS: { label: string; Icon: typeof IconHeart; text: string | ((price: PriceLookup) => string) }[] = [
  { ...ASK, text: 'Your bet today could be your meal tonight. Which one do you really need more?' },
  { ...MYTH, text: 'Myth: "I\'ll win back what I lost." Fact: there is no guarantee. Chasing losses usually means losing even more.' },
  {
    ...ASK,
    text: (price) => {
      const rice = price('rice_kg');
      return `A kilo of rice${inPlace(rice)} is about ${peso0(rice?.price)}. How many kilos did your last bet cost you?`;
    },
  },
  { ...MYTH, text: 'Myth: "One big win will fix my money problems." Fact: gambling rarely fixes debt. More often, it makes it bigger.' },
  { ...ASK, text: 'If you lose this money, what will you go without this week: food, fare, or a bill?' },
  { ...MYTH, text: `Myth: "It's only ₱${SMALL_BET}." Fact: ₱${SMALL_BET} a day is ₱${SMALL_BET * 30} a month. Small bets are still real money.` },
  {
    ...ASK,
    text: (price) =>
      `Even ${peso0(price('jeepney_ride')?.price)} is a ride home. Is a bet you will most likely lose worth more than that?`,
  },
  { ...MYTH, text: 'Myth: "If I keep playing, I\'ll win." Fact: the house earns from every bet. The longer you play, the more you lose.' },
  { ...ASK, text: 'Who at home is counting on the money in your pocket right now?' },
  { ...MYTH, text: 'Myth: "Winnings are free money." Fact: wins rarely stay. Most of it goes right back into the next bet.' },
  // LOVE NOTE: witty, love-quote style lines - gambling as a bad relationship.
  // Humor makes the message stick; the joke is on the house, never the user.
  { ...LOVE, text: 'Gambling apps are like that ex who says "this time will be different." It never is.' },
  { ...LOVE, text: 'A betting app is the perfect situationship: takes your money, never commits, and texts you at 2 AM.' },
  { ...LOVE, text: "The house doesn't love you back. It just loves your deposits." },
  { ...LOVE, text: '"One last bet" is the "I\'ll text you back" of gambling. We all know how that ends.' },
  { ...LOVE, text: "If gambling were a love story, you'd be the one paying for every date. Every single time." },
  { ...LOVE, text: 'A near-miss is the app saying "almost" so you\'ll stay. Classic mixed signals.' },
  { ...LOVE, text: "Roses are red, the odds aren't on your side. Your money left with the house and didn't even say goodbye." },
  { ...LOVE, text: 'Your bet-free streak is the only relationship that grows just by showing up. Check in today.' },
  { ...LOVE, text: 'Your Journey Map looks better in green. Betting apps only look good in their ads.' },
  { ...LOVE, text: 'Breaking up with gambling is hard. Your wallet is already writing you a thank-you note.' },
];

// Each app launch shows a fresh random 7 (Fisher-Yates shuffle, then take 7).
// Module scope = picked once per launch, stable while the app stays open.
const REALITY_CHECK_COUNT = 7;
function pickRealityChecks() {
  const deck = [...REALITY_CHECKS];
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck.slice(0, REALITY_CHECK_COUNT);
}
const SESSION_REALITY_CHECKS = pickRealityChecks();
// Bet-free streak: the 7-day strip (Monday-based; "today" comes from the clock).
const WEEK_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

// Line-art dice faces for a day's outcome - week strip and the bet buttons.
const DAY_FACE = {
  clean: require('../../assets/icons/line-smiling-master.png'),
  slip: require('../../assets/icons/line-sad-master.png'),
};

const QUICK_ACTIONS = [
  { Icon: IconPencil, accent: Colors.primaryDark, label: 'Write in diary', route: '/(tabs)/diary' as const },
  { Icon: IconCart, accent: Colors.secondaryDark, label: 'Price list', route: '/prices' as const },
  { Icon: IconBookOpen, accent: '#9b6bd1', label: 'Learn something', route: '/(tabs)/learn' as const },
  { Icon: IconBell, accent: '#d99a3a', label: 'Set reminder', route: '/settings' as const },
];

// Greeting that follows the actual clock.
function greetingFor(hour: number): string {
  if (hour < 5) return 'Up late';
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

export default function HomeScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const {
    streak,
    streakMarked,
    markStreak,
    addDiaryEntry,
    diaryEntries,
    spendingSummary,
    topGamblingApps,
    usageLogs,
    weeklyCheckinDue,
    latestK10,
    logSpend,
    logVisualizedWager,
  } = useAppContext();

  // Apps on this phone whose name looks like gambling (keyword scan) and that
  // the user hasn't answered about yet: ask one at a time. Only while app
  // monitoring is switched on - the scan needs that consent.
  const dialog = useDialog();
  useFocusEffect(
    React.useCallback(() => {
      let alive = true;
      (async () => {
        const prefs = await getMonitorPrefs();
        if (!prefs.consentGranted || !prefs.enabled) return;
        const pending = await scanInstalledApps();
        const ask = (i: number) => {
          if (!alive || i >= pending.length) return;
          const app = pending[i];
          dialog(
            `Is "${app.label}" a gambling app?`,
            'BettingLog found it on your phone. If it is, we will remind you when you open it.',
            [
              { text: 'Not gambling', style: 'cancel', onPress: () => confirmFlaggedApp(app.package, false).then(() => ask(i + 1)) },
              { text: 'Yes, watch it', onPress: () => confirmFlaggedApp(app.package, true).then(() => ask(i + 1)) },
            ],
          );
        };
        ask(0);
      })();
      return () => {
        alive = false;
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []),
  );

  const [selectedMood, setSelectedMood] = useState<number | null>(null);
  const [note, setNote] = useState('');
  const [dayStatus, setDayStatus] = useState<'clean' | 'slip' | null>(null);
  const [betAmount, setBetAmount] = useState('');
  const [betLogState, setBetLogState] = useState<'idle' | 'saving' | 'done'>('idle');
  const prices = usePrices();
  const [pickingPlace, setPickingPlace] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [readNotifs, setReadNotifs] = useState<string[]>([]);
  const [checkinOpen, setCheckinOpen] = useState(false);
  const scrollRef = useRef<ScrollView>(null);
  // Card's offset in the scroll content: body's y + the card's y within body.
  const bodyY = useRef(0);
  const checkinY = useRef(0);
  const [rcIndex, setRcIndex] = useState(0);

  const { width: winW } = useWindowDimensions();
  const rcCardW = winW - 48; // header horizontal padding is 24 each side
  const rcRef = useRef<ScrollView>(null);
  const rcScrollX = useRef(new Animated.Value(0)).current;
  const reduced = useReducedMotion();

  // Everything below keys off the real clock.
  const now = new Date();
  const todayIndex = (now.getDay() + 6) % 7; // 0 = Monday
  // Greeting: username, else first name (Google sign-ins have no username),
  // then the first word of any full name, then the email handle.
  const displayName =
    user?.username ||
    user?.firstName ||
    user?.displayName?.split(' ')[0] ||
    (user?.email ? user.email.split('@')[0] : 'friend');

  // Recent Insights - patterns pulled from the user's own logs this week.
  const thisWeekOpens = usageLogs.filter((l) => {
    const age = daysBetween(l.loggedDate, todayKey());
    return age >= 0 && age < 7;
  });
  const lateNightOpens = thisWeekOpens
    .filter((l) => {
      const hour = new Date(l.createdAt).getHours();
      return hour >= 22 || hour < 4;
    })
    .reduce((sum, l) => sum + l.openCount, 0);
  const topApp = topGamblingApps[0];
  const insights = [
    ...(lateNightOpens > 0
      ? [{ Icon: IconMoon, color: '#6b7cc9', label: 'Late-night pattern', desc: `${lateNightOpens} late-night open${lateNightOpens === 1 ? '' : 's'} this week - urges tend to peak after 10 PM`, tint: '#eef2ff' }]
      : []),
    ...(topApp
      ? [{ Icon: IconActivity, color: Colors.primaryDark, label: 'Most-opened app', desc: `${topApp.appName} • ${topApp.totalOpens} open${topApp.totalOpens === 1 ? '' : 's'} logged - that's where the habit lives`, tint: '#eef4fb' }]
      : []),
  ];

  const realityChecks = SESSION_REALITY_CHECKS;

  // App icon / site favicon for today's logged gambling opens (shared logic
  // with Visit Logs).
  const logoFor = useGamblingLogos(usageLogs.filter((l) => l.loggedDate === todayKey()).map((l) => l.appName));

  // In-app notifications shown by the bell - generated from live state.
  const notifs = useMemo(() => {
    const list: {
      id: string;
      Icon: React.ComponentType<{ size?: number; color?: string }>;
      color: string;
      logo?: string;
      title: string;
      body: string;
      time: string;
      // Where tapping it goes; omitted = the Daily Check-in card on this screen.
      route?: Href;
    }[] = [];

    // Gambling app/site detections (from the background monitor - each open is
    // logged to usageLogs). Surface today's most recent ones first so the bell
    // mirrors the system nudge with an in-app record of what was opened.
    const today = todayKey();
    const byTarget = new Map<string, GamblingUsageLog>(); // newest open per app/site
    usageLogs
      .filter((l) => l.loggedDate === today)
      .forEach((l) => {
        const prev = byTarget.get(l.appName);
        if (!prev || +new Date(l.createdAt) > +new Date(prev.createdAt)) byTarget.set(l.appName, l);
      });
    [...byTarget.values()]
      .sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt))
      .slice(0, 3)
      .forEach((l) => {
        // Real app icon if we have it, else the site's favicon.
        const { uri: logo, isSite } = logoFor(l.appName);
        const mins = Math.max(0, Math.floor((Date.now() - +new Date(l.createdAt)) / 60000));
        const time = mins < 1 ? 'just now' : mins < 60 ? `${mins}m ago` : 'today';
        list.push({
          id: `gamble-${l.id}`,
          Icon: IconActivity,
          color: '#c9433f',
          logo,
          title: isSite ? 'Gambling site visited' : 'Gambling app opened',
          body: `You opened ${l.appName}. Take a breath before you continue - the urge fades in ~10 minutes.`,
          time,
          route: '/visit-logs',
        });
      });

    if (weeklyCheckinDue) {
      list.push({ id: 'weekly-checkin', Icon: IconClipboard, color: Colors.primaryDark, title: 'Distress check-in due', body: 'Ten quick questions about how you have been feeling.', time: 'now', route: '/weekly-checkin' });
    }
    if (streak > 0) {
      list.push({ id: 'streak', Icon: IconFlame, color: '#d99a3a', title: 'Streak milestone', body: `${streak} bet-free day${streak === 1 ? '' : 's'} in a row - keep it going!`, time: 'today', route: '/(tabs)/diary' });
    }
    if (spendingSummary && spendingSummary.limit > 0 && spendingSummary.isCritical) {
      list.push({ id: 'limit', Icon: IconTarget, color: '#c9433f', title: 'Limit reminder', body: limitProximity(spendingSummary), time: 'today', route: '/settings/spending-limit' });
    }
    if (!streakMarked) {
      list.push({ id: 'daily', Icon: IconClock, color: Colors.textMuted, title: 'Daily check-in', body: 'How are you feeling today? Take a moment.', time: 'today' });
    }
    return list;
  }, [usageLogs, logoFor, weeklyCheckinDue, streak, streakMarked, spendingSummary]);

  // Reality Check: gentle auto-advance that slides to the next card. Manual
  // swipes update the index via onMomentumScrollEnd below.
  useEffect(() => {
    const id = setInterval(() => {
      setRcIndex((i) => {
        const next = (i + 1) % realityChecks.length;
        rcRef.current?.scrollTo({ x: next * rcCardW, animated: true });
        return next;
      });
    }, 4600);
    return () => clearInterval(id);
  }, [realityChecks.length, rcCardW]);

  const onRcScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const i = Math.round(e.nativeEvent.contentOffset.x / rcCardW);
    if (i !== rcIndex) setRcIndex(i);
  };

  // Card i's neighbourhood in scroll offset: previous page, its page, next page.
  const near = (i: number) => [(i - 1) * rcCardW, i * rcCardW, (i + 1) * rcCardW];
  // Bubble motion tied to the swipe: the centred card/dot is full size and
  // opaque, its neighbours shrink and fade, so slides "inflate" into place.
  const bubble = (i: number, minScale: number, minOpacity: number) => ({
    opacity: rcScrollX.interpolate({ inputRange: near(i), outputRange: [minOpacity, 1, minOpacity], extrapolate: 'clamp' }),
    transform: [
      {
        scale: rcScrollX.interpolate({
          inputRange: near(i),
          outputRange: reduced ? [1, 1, 1] : [minScale, 1, minScale],
          extrapolate: 'clamp',
        }),
      },
    ],
  });

  const goToCard = (i: number) => {
    setRcIndex(i);
    rcRef.current?.scrollTo({ x: i * rcCardW, animated: true });
  };

  // Persist today's outcome (streaks table) and ALWAYS file a diary entry -
  // the week strip and the journey map both read the day's record from the
  // diary, so every check-in leaves a durable trace.
  const logDay = async (clean: boolean) => {
    setDayStatus(clean ? 'clean' : 'slip');
    toggleCheckin(false); // fold back to just the week strip
    try {
      await markStreak(clean);
      const mood = selectedMood !== null ? MOODS[selectedMood].label : 'Okay';
      await addDiaryEntry(mood, note.trim() || (clean ? 'Stayed bet-free today.' : 'Slipped today - logged it honestly.'));
      setNote('');
      setSelectedMood(null);
    } catch {
      // Persistence failed (e.g. offline) - the local state still reflects the tap.
    }
  };

  const logged = streakMarked || dayStatus !== null;

  // A day's notes mark a slip when they carry the honest-slip wording the
  // check-in writes (same heuristic the journey map uses).
  const looksGambled = isSlipNote;

  // Real per-day statuses for this week, read from the diary record - so
  // yesterday keeps its check or cross even after the streak resets.
  const weekStatus = WEEK_DAYS.map((_, i) => {
    const d = new Date(now);
    d.setDate(now.getDate() - todayIndex + i);
    const dayEntries = diaryEntries[todayKey(d)];
    const logged = dayEntries && dayEntries.length > 0;
    const gambled = logged && looksGambled(dayEntries.map((e) => e.note).join(' '));
    if (i > todayIndex) return 'upcoming';
    if (i === todayIndex) {
      if (dayStatus) return dayStatus;
      if (logged) return gambled ? 'slip' : 'clean';
      return streakMarked ? 'clean' : 'today';
    }
    if (logged) return gambled ? 'slip' : 'clean';
    return 'upcoming'; // no check-in recorded that day
  });

  const amount = parseInt(betAmount.replace(/[^0-9]/g, ''), 10) || 0;

  // Save each amount the user checks here (Profile's "Visualized bets" card).
  // Waits 2 s after the last keystroke so "1", "15", "150" count once as 150.
  const lastVisualized = useRef(0);
  useEffect(() => {
    if (amount <= 0 || amount === lastVisualized.current) return;
    const t = setTimeout(() => {
      lastVisualized.current = amount;
      logVisualizedWager(amount).catch(() => {});
    }, 2000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [amount]);

  // Pipe the typed amount into spending_logs so the monthly limit tracks it.
  const logBetAsSpend = async () => {
    if (amount <= 0 || betLogState === 'saving') return;
    setBetLogState('saving');
    try {
      await logSpend(amount, 'Logged from "What\'s the bet really worth?"');
      setBetLogState('done');
      setBetAmount('');
    } catch {
      setBetLogState('idle');
    }
  };
  // "See it in real things": the first few price items the amount can buy,
  // at the user's local prices.
  // Up to 9 things; 3 show until "Show more". Collapses again for a new amount.
  const alternatives = prices.realThings(amount, 9);
  const [showAllAlts, setShowAllAlts] = useState(false);
  useEffect(() => setShowAllAlts(false), [amount]);
  const shownAlts = showAllAlts ? alternatives : alternatives.slice(0, 3);
  const priceSources = describeSources(alternatives.map((a) => a.p));

  const unread = notifs.filter((n) => !readNotifs.includes(n.id)).length;
  const markAllRead = () => setReadNotifs(notifs.map((n) => n.id));

  // Daily Check-in drops down (mood, note, buttons) on tap of a day / header.
  const toggleCheckin = (open = !checkinOpen) => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setCheckinOpen(open);
  };

  // Tapping a notification marks it read and goes where it points; the daily
  // check-in reminder scrolls to the card on this screen and opens it.
  const openNotif = (id: string, route?: Href) => {
    setReadNotifs((r) => (r.includes(id) ? r : [...r, id]));
    setNotifOpen(false);
    if (route) {
      router.push(route);
      return;
    }
    scrollRef.current?.scrollTo({ y: Math.max(0, checkinY.current - 16), animated: true });
    toggleCheckin(true);
  };

  return (
    <SafeAreaView style={styles.root}>
      <ScrollView ref={scrollRef} contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {/* Header */}
        <LinearGradient colors={Colors.headerGradient} style={styles.header} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}>
          <View style={styles.headerRow}>
            <View style={styles.greetingBlock}>
              <Text style={styles.greetingLine}>{greetingFor(now.getHours())}</Text>
              <Text style={styles.greetingName} numberOfLines={1}>{displayName}</Text>
              <Text style={styles.greetingSub}>One calm day at a time.</Text>
            </View>
            <TouchableOpacity
              style={styles.iconBtn}
              activeOpacity={0.7}
              onPress={() => setNotifOpen(true)}
              accessibilityRole="button"
              accessibilityLabel={`Notifications, ${unread} unread`}
            >
              <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={Colors.textMuted} strokeWidth="2" strokeLinecap="round">
                <Path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
                <Path d="M13.73 21a2 2 0 0 1-3.46 0" />
              </Svg>
              {unread > 0 && (
                <View style={styles.badge}>
                  <Text style={styles.badgeText}>{unread}</Text>
                </View>
              )}
            </TouchableOpacity>
          </View>

          {/* Reality Check - swipeable colour slide cards */}
          <View style={styles.realityWrap}>
            <Animated.ScrollView
              ref={rcRef}
              horizontal
              pagingEnabled
              showsHorizontalScrollIndicator={false}
              onScroll={Animated.event([{ nativeEvent: { contentOffset: { x: rcScrollX } } }], { useNativeDriver: false })}
              onMomentumScrollEnd={onRcScroll}
              scrollEventThrottle={16}
              decelerationRate="fast"
            >
              {realityChecks.map((c, i) => {
                const t = REALITY_TINTS[i % REALITY_TINTS.length];
                const CardIcon = c.Icon;
                return (
                  <Animated.View key={i} style={[styles.realityCard, { width: rcCardW, backgroundColor: t.bg }, bubble(i, 0.9, 0.55)]}>
                    <View style={styles.realityIcon}>
                      <CardIcon size={18} color={t.accent} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.realityLabel, { color: t.accent }]}>{c.label}</Text>
                      <Text numberOfLines={3} style={styles.realityText}>
                        {typeof c.text === 'function' ? c.text(prices.priceOf) : c.text}
                      </Text>
                    </View>
                  </Animated.View>
                );
              })}
            </Animated.ScrollView>
            <View style={styles.dotsRow}>
              <GooeyDots
                scrollX={rcScrollX}
                pageWidth={rcCardW}
                colors={realityChecks.map((_, i) => REALITY_TINTS[i % REALITY_TINTS.length].accent)}
                onPressDot={goToCard}
                labelFor={(i) => `Reality check ${i + 1} of ${realityChecks.length}`}
              />
            </View>
          </View>
        </LinearGradient>

        <View style={styles.body} onLayout={(e) => (bodyY.current = e.nativeEvent.layout.y)}>
          {/* Weekly questionnaire banner - shows while this week's check-in is unanswered */}
          {weeklyCheckinDue && (
            <TouchableOpacity
              style={styles.checkinBanner}
              onPress={() => router.push('/weekly-checkin')}
              activeOpacity={0.8}
              accessibilityRole="button"
              accessibilityLabel="Weekly check-in is due. Answer now."
            >
              <IconClipboard size={20} color={Colors.primaryDark} />
              <View style={{ flex: 1 }}>
                <Text style={styles.checkinBannerTitle}>Distress check-in due</Text>
                <Text style={styles.checkinBannerSub}>
                  {latestK10
                    ? `Last taken ${new Date(latestK10.date).toLocaleDateString('en-PH', { month: 'short', day: 'numeric' })} · ten quick questions.`
                    : "Ten quick questions about how you've been feeling."}
                </Text>
              </View>
              <Text style={styles.checkinBannerGo}>Answer →</Text>
            </TouchableOpacity>
          )}
          {/* Done this week: just the date it was last taken */}
          {!weeklyCheckinDue && latestK10 && (
            <View style={styles.k10Done}>
              <IconClipboard size={16} color={Colors.textMuted} />
              <Text style={styles.k10DoneText}>
                Distress check-in (K10) last taken{' '}
                {new Date(latestK10.date).toLocaleDateString('en-PH', { month: 'short', day: 'numeric' })}
              </Text>
            </View>
          )}

          {/* Daily Check-in (streak + mood + note + bet-or-not) */}
          <LinearGradient
            colors={['#ffffff', '#f3f9ff', '#eef7f1']}
            style={styles.card}
            start={{ x: 0, y: 0 }}
            end={{ x: 0, y: 1 }}
            onLayout={(e) => (checkinY.current = bodyY.current + e.nativeEvent.layout.y)}
          >
            {/* Header + week strip: tap to drop the check-in down / fold it up */}
            <Pressable
              onPress={() => toggleCheckin()}
              accessibilityRole="button"
              accessibilityState={{ expanded: checkinOpen }}
              accessibilityLabel={logged ? 'Daily check-in, today logged' : 'Daily check-in, tap to check in'}
            >
            <View style={styles.checkinHeader}>
              <View>
                <Text style={styles.cardTitle}>Daily Check-in</Text>
                <Text style={styles.cardSub}>Consecutive bet-free days</Text>
              </View>
              <View style={styles.flameBadge}>
                <IconFlame size={15} color="#d99a3a" />
                <Text style={styles.flameCount}>{streak}</Text>
              </View>
            </View>

            {/* Weekly strip */}
            <View style={styles.daysRow}>
              {WEEK_DAYS.map((day, i) => {
                const status = weekStatus[i];
                return (
                  <View key={i} style={styles.dayCol}>
                    {status === 'clean' && (
                      <LinearGradient colors={[Colors.secondaryDark, Colors.secondary]} style={styles.dayCircle}>
                        <Image source={DAY_FACE.clean} style={styles.dayFace} />
                      </LinearGradient>
                    )}
                    {status === 'slip' && (
                      <View style={[styles.dayCircle, styles.dayCircleSlip]}>
                        <Image source={DAY_FACE.slip} style={styles.dayFace} />
                      </View>
                    )}
                    {status === 'today' && (
                      <View style={[styles.dayCircle, styles.dayCircleToday]}>
                        <Text style={styles.dayNum}>{i + 1}</Text>
                      </View>
                    )}
                    {status === 'upcoming' && (
                      <View style={[styles.dayCircle, styles.dayCircleEmpty]}>
                        <Text style={styles.dayNum}>{i + 1}</Text>
                      </View>
                    )}
                    <Text style={[styles.dayLabel, i === todayIndex && styles.dayLabelToday]}>{day}</Text>
                  </View>
                );
              })}
            </View>
            </Pressable>

            {/* Dropped down: mood, note and bet-or-not (persists to the streaks
                table) - or, once today is logged, just the outcome. */}
            {checkinOpen && (
            <>
            <View style={styles.divider} />
            {!logged && (
              <>
                <Text style={styles.blockLabel}>What's keeping you strong today?</Text>
                <MoodPicker value={selectedMood} onChange={setSelectedMood} style={{ marginBottom: 14 }} />
                <TextInput
                  style={styles.noteInput}
                  value={note}
                  onChangeText={setNote}
                  placeholder="Add a note (optional)…"
                  placeholderTextColor={Colors.textLight}
                  multiline
                />
              </>
            )}
            {!logged ? (
              <View style={styles.betRow}>
                <TouchableOpacity
                  onPress={() => logDay(true)}
                  activeOpacity={0.85}
                  style={{ flex: 1 }}
                  accessibilityRole="button"
                  accessibilityLabel="I stayed bet-free today"
                >
                  <LinearGradient colors={[Colors.secondaryDark, Colors.secondary]} style={styles.betBtn} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}>
                    <View style={styles.betBtnIcon}>
                      <Image source={DAY_FACE.clean} style={styles.betFace} />
                    </View>
                    <Text style={styles.betBtnText}>Bet-free</Text>
                  </LinearGradient>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => logDay(false)}
                  activeOpacity={0.85}
                  style={{ flex: 1 }}
                  accessibilityRole="button"
                  accessibilityLabel="I gambled today"
                >
                  <LinearGradient colors={['#ddb03a', MOOD_COLOR.Struggling]} style={styles.betBtn} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}>
                    <View style={styles.betBtnIcon}>
                      <Image source={DAY_FACE.slip} style={styles.betFace} />
                    </View>
                    <Text style={styles.betBtnText}>I gambled</Text>
                  </LinearGradient>
                </TouchableOpacity>
              </View>
            ) : weekStatus[todayIndex] === 'clean' ? (
              <View style={styles.resultClean}>
                <View style={styles.resultCheck}>
                  <IconCheck size={13} color={Colors.white} strokeWidth={3} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.resultCleanTitle}>Bet-free day logged!</Text>
                  <Text style={styles.resultCleanSub}>That's {streak} bet-free day{streak === 1 ? '' : 's'} in a row.</Text>
                </View>
              </View>
            ) : (
              <View style={styles.resultSlip}>
                <IconSunrise size={20} color="#c2703a" />
                <View style={{ flex: 1 }}>
                  <Text style={styles.resultSlipTitle}>Logged honestly - that takes courage.</Text>
                  <Text style={styles.resultSlipSub}>Tomorrow is a fresh start. Your awareness is growing.</Text>
                </View>
              </View>
            )}
            </>
            )}
          </LinearGradient>

          {/* Smart math - What's the bet really worth? */}
          <View style={styles.mathCard}>
            <Text style={styles.mathTitle}>What's the bet really worth?</Text>
            <Text style={styles.mathSub}>Type how much you were about to bet</Text>

            {/* Whose prices: national until the user chooses their town. */}
            <View style={styles.placeRow}>
              <IconMapPin size={14} color={Colors.textMuted} />
              <Text style={styles.placeText} numberOfLines={2}>
                {prices.placeLabel}
              </Text>
              <TouchableOpacity
                onPress={() => setPickingPlace(true)}
                disabled={!prices.areas.length}
                style={styles.placeBtn}
                accessibilityRole="button"
                accessibilityLabel="Choose your town for local market prices"
              >
                <Text style={styles.placeBtnText}>{prices.isNational ? 'Choose my town' : 'Change'}</Text>
              </TouchableOpacity>
            </View>
            <PlacePicker
              visible={pickingPlace}
              areas={prices.areas}
              current={prices.area}
              onPick={(a) => {
                prices.chooseArea(a);
                setPickingPlace(false);
              }}
              onClose={() => setPickingPlace(false)}
            />

            <View style={styles.mathInputRow}>
              <View style={styles.pesoBox}>
                <Text style={styles.pesoSign}>₱</Text>
              </View>
              <TextInput
                style={styles.mathInput}
                value={betAmount}
                onChangeText={(text) => {
                  setBetAmount(text);
                  if (betLogState === 'done') setBetLogState('idle');
                }}
                placeholder="0"
                placeholderTextColor={Colors.textLight}
                keyboardType="number-pad"
                accessibilityLabel="Amount you were about to bet"
              />
            </View>

            {amount > 0 ? (
              <View style={styles.altList}>
                <Text style={styles.altHeader}>{peso(amount)} could be…</Text>
                {alternatives.length > 0 ? (
                  shownAlts.map((a) => {
                    const AltIcon = priceItemIcon(a.icon);
                    return (
                      <View key={a.key} style={styles.altRow}>
                        <AltIcon size={18} color={Colors.primaryDark} />
                        <Text style={styles.altText}>
                          <Text style={styles.altCount}>{a.count}</Text> {a.unit}
                        </Text>
                      </View>
                    );
                  })
                ) : (
                  <Text style={styles.altHint}>Even small amounts add up - every peso kept counts.</Text>
                )}
                {alternatives.length > 3 && (
                  <Pressable
                    onPress={() => {
                      LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
                      setShowAllAlts((v) => !v);
                    }}
                    style={({ pressed }) => [styles.altMore, pressed && { opacity: 0.6 }]}
                    accessibilityRole="button"
                    accessibilityState={{ expanded: showAllAlts }}
                  >
                    <Text style={styles.altMoreText}>{showAllAlts ? 'Show less' : `Show ${alternatives.length - 3} more`}</Text>
                    <View style={{ transform: [{ rotate: showAllAlts ? '-90deg' : '90deg' }] }}>
                      <IconChevronRight size={14} color={Colors.primaryDark} />
                    </View>
                  </Pressable>
                )}
                {alternatives.length > 0 && <Text style={styles.altSource}>Prices: {priceSources}</Text>}
                <TouchableOpacity
                  style={styles.logBetBtn}
                  onPress={logBetAsSpend}
                  disabled={betLogState === 'saving'}
                  accessibilityLabel="Log this amount to my monthly spending"
                >
                  <Text style={styles.logBetText}>
                    {betLogState === 'saving' ? 'Logging…' : `I bet this - add ${peso(amount)} to my spending`}
                  </Text>
                </TouchableOpacity>
              </View>
            ) : betLogState === 'done' ? (
              <View style={styles.logBetDone}>
                <Text style={styles.logBetDoneText}>✓ Added to your monthly spending</Text>
              </View>
            ) : (
              <View style={styles.seeRealHint}>
                <Text style={styles.seeRealText}>See it in real things  →</Text>
              </View>
            )}
          </View>

          {/* Quick Actions */}
          <Text style={styles.sectionTitle}>Quick Actions</Text>
          <View style={styles.quickRow}>
            {QUICK_ACTIONS.map((action) => (
              <TouchableOpacity
                key={action.label}
                onPress={() => router.push(action.route)}
                style={styles.quickCard}
                activeOpacity={0.7}
                accessibilityRole="button"
                accessibilityLabel={action.label}
              >
                <View style={[styles.quickChip, { backgroundColor: action.accent + '14' }]}>
                  <action.Icon size={18} color={action.accent} />
                </View>
                <Text style={styles.quickLabel}>{action.label}</Text>
              </TouchableOpacity>
            ))}
          </View>

          {/* Recent Insights - derived from the user's own logs, never canned */}
          <Text style={styles.sectionTitle}>Recent Insights</Text>
          {insights.length === 0 ? (
            <View style={styles.insightCard}>
              <View style={[styles.insightChip, { backgroundColor: '#f0fdf4' }]}>
                <IconLeaf size={18} color={Colors.secondaryDark} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.insightTitle}>No patterns yet</Text>
                <Text style={styles.insightDesc}>Insights appear here as your own logs build up.</Text>
              </View>
            </View>
          ) : (
            insights.map((insight) => (
              <View key={insight.label} style={styles.insightCard}>
                <View style={[styles.insightChip, { backgroundColor: insight.tint }]}>
                  <insight.Icon size={18} color={insight.color} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.insightTitle}>{insight.label}</Text>
                  <Text style={styles.insightDesc}>{insight.desc}</Text>
                </View>
              </View>
            ))
          )}
        </View>
      </ScrollView>

      {/* Notifications panel */}
      <Modal visible={notifOpen} transparent animationType="fade" onRequestClose={() => setNotifOpen(false)}>
        <Pressable style={styles.notifBackdrop} onPress={() => setNotifOpen(false)}>
          <Pressable style={styles.notifPanel} onPress={(e) => e.stopPropagation()}>
            <View style={styles.notifHeader}>
              <Text style={styles.notifTitle}>Notifications</Text>
              {unread > 0 && (
                <TouchableOpacity onPress={markAllRead} accessibilityRole="button" accessibilityLabel="Mark all as read">
                  <Text style={styles.notifMarkAll}>Mark all read</Text>
                </TouchableOpacity>
              )}
            </View>
            <ScrollView style={{ maxHeight: 380 }} showsVerticalScrollIndicator={false}>
              {notifs.length === 0 && (
                <Text style={styles.notifEmpty}>Nothing right now - you're all caught up.</Text>
              )}
              {notifs.map((n) => {
                const isUnread = !readNotifs.includes(n.id);
                return (
                  <TouchableOpacity
                    key={n.id}
                    onPress={() => openNotif(n.id, n.route)}
                    activeOpacity={0.7}
                    accessibilityRole="button"
                    accessibilityLabel={`${n.title}. ${n.body}`}
                    style={[styles.notifItem, isUnread && styles.notifItemUnread]}
                  >
                    <View style={styles.notifIcon}>
                      {n.logo ? (
                        <Image source={{ uri: n.logo }} style={styles.notifLogo} />
                      ) : (
                        <n.Icon size={17} color={n.color} />
                      )}
                    </View>
                    <View style={{ flex: 1 }}>
                      <View style={styles.notifItemTop}>
                        <Text style={styles.notifItemTitle}>{n.title}</Text>
                        <Text style={styles.notifTime}>{n.time}</Text>
                      </View>
                      <Text style={styles.notifBody}>{n.body}</Text>
                    </View>
                    {isUnread && <View style={styles.unreadDot} />}
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.bg },
  scroll: { paddingBottom: 24 },
  header: { padding: 24, paddingTop: 16, borderBottomLeftRadius: 28, borderBottomRightRadius: 28 },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  greetingBlock: { flex: 1, paddingRight: 12 },
  greetingLine: { fontSize: 14, color: Colors.textMuted, fontWeight: '500' },
  greetingName: { fontSize: 24, fontWeight: '800', color: Colors.text, letterSpacing: -0.5, marginTop: 1 },
  greetingSub: { fontSize: 13, color: Colors.textMuted, marginTop: 3 },
  iconBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.6)', alignItems: 'center', justifyContent: 'center' },
  badge: { position: 'absolute', top: 4, right: 4, minWidth: 16, height: 16, borderRadius: 8, backgroundColor: '#e05252', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 3, borderWidth: 1.5, borderColor: '#eaf2f6' },
  badgeText: { color: Colors.white, fontSize: 9, fontWeight: '800' },
  avatar: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: Colors.white, fontWeight: '700', fontSize: 16 },
  realityWrap: { marginTop: 18 },
  realityCard: {
    height: 92, // fixed so long and short messages take the same space
    borderRadius: 18,
    padding: 14,
    flexDirection: 'row',
    gap: 12,
    alignItems: 'center',
  },
  realityIcon: { width: 38, height: 38, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.7)', alignItems: 'center', justifyContent: 'center' },
  realityLabel: { fontSize: 11, fontWeight: '700', letterSpacing: 1, marginBottom: 3 },
  realityText: { fontSize: 14, color: Colors.text, lineHeight: 20, height: 60 },
  // Bottom-right, in the header's deep blue so they read on the blue-mint gradient.
  dotsRow: { flexDirection: 'row', marginTop: 10, justifyContent: 'flex-end', paddingRight: 6 },

  body: { padding: 24, gap: 16 },
  card: { backgroundColor: Colors.bgCard, borderRadius: 22, padding: 20, shadowColor: '#22303e', shadowOpacity: 0.06, shadowRadius: 14, shadowOffset: { width: 0, height: 4 }, elevation: 2 },
  checkinHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 },
  cardTitle: { fontSize: 16, fontWeight: '700', color: Colors.text },
  cardSub: { fontSize: 12, color: Colors.textMuted, marginTop: 2 },
  flameBadge: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: '#fef9ec', borderRadius: 12, paddingHorizontal: 12, paddingVertical: 6 },
  flameCount: { fontSize: 16, fontWeight: '700', color: '#92400e' },
  daysRow: { flexDirection: 'row', justifyContent: 'space-between' },
  dayCol: { alignItems: 'center', gap: 6 },
  dayCircle: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  dayCircleToday: { borderWidth: 2, borderColor: Colors.secondary, borderStyle: 'dashed', backgroundColor: 'transparent' },
  dayCircleEmpty: { backgroundColor: Colors.bg },
  dayCircleSlip: { backgroundColor: MOOD_COLOR.Struggling },
  dayNum: { fontSize: 11, color: Colors.textLight, fontWeight: '500' },
  dayLabel: { fontSize: 10, color: Colors.textLight },
  dayLabelToday: { color: Colors.secondaryDark, fontWeight: '700' },
  // Transparent spacer: keeps the vertical rhythm but shows no line against
  // the card's gradient background.
  divider: { height: 1, backgroundColor: 'transparent', marginVertical: 18 },
  blockLabel: { fontSize: 13, fontWeight: '600', color: Colors.textMuted, marginBottom: 12 },
  noteInput: {
    padding: 14,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: Colors.border,
    backgroundColor: Colors.bg,
    fontSize: 14,
    color: Colors.text,
    minHeight: 56,
    lineHeight: 20,
    marginBottom: 14,
  },
  betRow: { flexDirection: 'row', gap: 10 },
  betBtn: {
    height: 60,
    borderRadius: 16,
    paddingHorizontal: 16,
    justifyContent: 'center',
    overflow: 'hidden',
  },
  // Faded mascot peeking in from the bottom-right edge (cropped by the button).
  betBtnIcon: { position: 'absolute', right: -4, bottom: -12, opacity: 0.4 },
  betFace: { width: 72, height: 72 },
  // Zoomed in on the face (it sits left of centre in the art); the circle clips the rest.
  dayFace: { position: 'absolute', width: 58, height: 58, left: -4, top: -10 },
  betBtnText: { color: Colors.white, fontSize: 15, fontWeight: '800' },
  resultCheck: { width: 24, height: 24, borderRadius: 12, backgroundColor: Colors.secondary, alignItems: 'center', justifyContent: 'center' },
  resultClean: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#f0fdf4', borderWidth: 1.5, borderColor: '#86efac', borderRadius: 14, padding: 16 },
  resultCleanTitle: { fontSize: 15, fontWeight: '700', color: '#166534' },
  resultCleanSub: { fontSize: 12, color: '#4f9a74', marginTop: 2 },
  resultSlip: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#fff7ed', borderWidth: 1.5, borderColor: '#fed7aa', borderRadius: 14, padding: 16 },
  resultSlipTitle: { fontSize: 14, fontWeight: '700', color: '#9a3412' },
  resultSlipSub: { fontSize: 12, color: '#c2703a', marginTop: 2 },
  checkinBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#eef6ff',
    borderRadius: 18,
    padding: 16,
    shadowColor: '#22303e',
    shadowOpacity: 0.05,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 3 },
    elevation: 1,
  },
  checkinBannerTitle: { fontSize: 14, fontWeight: '700', color: Colors.primaryDark },
  checkinBannerSub: { fontSize: 12, color: Colors.textMuted, marginTop: 2 },
  k10Done: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 4 },
  k10DoneText: { fontSize: 12.5, color: Colors.textMuted },
  checkinBannerGo: { fontSize: 13, fontWeight: '700', color: Colors.primary },

  mathCard: { backgroundColor: Colors.bgCard, borderRadius: 22, padding: 20, shadowColor: '#22303e', shadowOpacity: 0.06, shadowRadius: 14, shadowOffset: { width: 0, height: 4 }, elevation: 2 },
  mathTitle: { fontSize: 16, fontWeight: '700', color: Colors.text },
  mathSub: { fontSize: 12, color: Colors.textMuted, marginTop: 3, marginBottom: 10 },
  placeRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 12 },
  placeText: { flex: 1, fontSize: 12, color: Colors.textMuted },
  placeBtn: { minHeight: 32, minWidth: 96, paddingHorizontal: 12, borderRadius: 16, backgroundColor: '#eef4fb', alignItems: 'center', justifyContent: 'center' },
  placeBtnText: { fontSize: 12, fontWeight: '700', color: Colors.primaryDark },
  altMore: { flexDirection: 'row', alignItems: 'center', alignSelf: 'center', gap: 4, minHeight: 40, paddingHorizontal: 12 },
  altMoreText: { fontSize: 13, fontWeight: '700', color: Colors.primaryDark },
  altSource: { fontSize: 11, color: Colors.textLight, marginTop: 6 },
  mathInputRow: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  pesoBox: { width: 48, height: 52, borderRadius: 14, backgroundColor: Colors.primary, alignItems: 'center', justifyContent: 'center' },
  pesoSign: { color: Colors.white, fontSize: 22, fontWeight: '800' },
  mathInput: { flex: 1, height: 52, borderRadius: 14, backgroundColor: Colors.bg, paddingHorizontal: 16, fontSize: 22, fontWeight: '700', color: Colors.text },
  seeRealHint: { marginTop: 14, borderRadius: 14, borderWidth: 1.5, borderColor: Colors.border, borderStyle: 'dashed', paddingVertical: 14, alignItems: 'center' },
  seeRealText: { fontSize: 13, fontWeight: '600', color: Colors.primary },
  altList: { marginTop: 14, gap: 2 },
  altHeader: { fontSize: 12, fontWeight: '700', color: Colors.primaryDark, letterSpacing: 0.3, marginBottom: 8 },
  altRow: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: Colors.bg, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 11, marginBottom: 8 },
  altText: { fontSize: 14, color: Colors.text },
  altCount: { fontSize: 15, fontWeight: '800', color: Colors.primaryDark },
  altHint: { fontSize: 13, color: Colors.textMuted, fontStyle: 'italic', lineHeight: 19 },
  logBetBtn: { marginTop: 6, borderRadius: 14, backgroundColor: Colors.primary, paddingVertical: 13, alignItems: 'center' },
  logBetText: { fontSize: 13, fontWeight: '700', color: Colors.white },
  logBetDone: { marginTop: 14, borderRadius: 14, backgroundColor: Colors.bg, paddingVertical: 14, alignItems: 'center' },
  logBetDoneText: { fontSize: 13, fontWeight: '600', color: Colors.primaryDark },

  sectionTitle: { fontSize: 15, fontWeight: '700', color: Colors.text },
  quickRow: { flexDirection: 'row', gap: 10 },
  quickCard: {
    flex: 1,
    backgroundColor: Colors.bgCard,
    borderRadius: 18,
    padding: 14,
    alignItems: 'center',
    gap: 8,
    shadowColor: '#22303e',
    shadowOpacity: 0.05,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 3 },
    elevation: 1,
  },
  quickChip: { width: 40, height: 40, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  quickLabel: { fontSize: 11, fontWeight: '600', color: Colors.textMuted, textAlign: 'center' },
  // Informational, not a button: flat on the page background, no shadow, so it
  // reads clearly as non-tappable next to the white action cards.
  insightCard: {
    backgroundColor: Colors.bg,
    borderRadius: 16,
    paddingVertical: 12,
    paddingHorizontal: 4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  insightChip: { width: 42, height: 42, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  insightTitle: { fontSize: 14, fontWeight: '600', color: Colors.text, marginBottom: 2 },
  insightDesc: { fontSize: 12, color: Colors.textMuted },

  // Notifications panel
  notifBackdrop: { flex: 1, backgroundColor: 'rgba(15,22,32,0.35)', paddingTop: 78, paddingHorizontal: 16, alignItems: 'flex-end' },
  notifPanel: { width: '100%', maxWidth: 380, backgroundColor: Colors.bgCard, borderRadius: 20, padding: 8, shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 24, shadowOffset: { width: 0, height: 8 }, elevation: 12 },
  notifHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12, paddingTop: 10, paddingBottom: 8 },
  notifTitle: { fontSize: 16, fontWeight: '700', color: Colors.text },
  notifMarkAll: { fontSize: 12, fontWeight: '600', color: Colors.primary },
  notifItem: { flexDirection: 'row', gap: 12, alignItems: 'flex-start', padding: 12, borderRadius: 14 },
  notifItemUnread: { backgroundColor: '#f2f8fd' },
  notifIcon: { width: 38, height: 38, borderRadius: 10, backgroundColor: Colors.bg, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  notifLogo: { width: 30, height: 30, borderRadius: 7 },
  notifItemTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  notifItemTitle: { fontSize: 14, fontWeight: '700', color: Colors.text },
  notifTime: { fontSize: 11, color: Colors.textLight },
  notifBody: { fontSize: 12.5, color: Colors.textMuted, lineHeight: 18, marginTop: 2 },
  notifEmpty: { fontSize: 13, color: Colors.textMuted, textAlign: 'center', paddingVertical: 24 },
  unreadDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: Colors.primary, marginTop: 6 },
});
