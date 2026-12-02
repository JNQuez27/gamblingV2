// src/components/diary/JourneyMap.tsx
//
// Duolingo-style journey map for the diary tab: a dotted path snaking through
// day nodes. Reading top → bottom:
//   - LOCKED_AHEAD locked future days (tap → the lock wiggles + "It's locked")
//   - tomorrow (tap → "Come back tomorrow for your check-in")
//   - TODAY, where "YOU ARE HERE" + the mascot sit. Not checked in yet → tap
//     opens a prompt to check in; already logged → tap shows the day's details
//   - every previously logged day (bet-free green / gambled warm yellow)
// The map opens scrolled to today so the user can scroll up to see what's
// ahead. The detail card is capped in height so it never covers the whole map;
// long notes clamp to 3 lines with Show more / Show less and scroll inside it.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Pressable,
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  Dimensions,
  Animated,
  Easing,
  Platform,
} from 'react-native';
import { useRouter, useFocusEffect } from 'expo-router';
import Svg, { Path, Rect, Circle } from 'react-native-svg';
import { Colors } from '@/constants/colors';
import { SLIP } from '@/constants/moods';
import { useAppContext } from '@/hooks/useAppContext';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { isSlipNote } from '@/utils/diary';
import { todayKey, clockTime, shortMonthDay } from '@/utils/date';
import { IconX, IconLeaf, IconChevronRight } from '@/components/ui/icons';
import Mascot from '@/components/ui/Mascot';
import ExpandableText from '@/components/ui/ExpandableText';

const { width: SCREEN_W } = Dimensions.get('window');

// Serif body to match the Diary Notes "paper" journal treatment (Noto Serif on
// Android, Georgia on iOS).
const SERIF = Platform.OS === 'ios' ? 'Georgia' : 'serif';

const NODE = 64;
const LEVEL_GAP = 180; // roomy enough for the badge + mascot stack above today
const TOP_PAD = 130;
const BOTTOM_PAD = 80;
// Future days shown locked above tomorrow - enough that the board always has
// something to scroll up to, so the journey reads as a path ahead.
const LOCKED_AHEAD = 5;
// The detail card never takes more than this share of the map area.
const CARD_MAX_FRACTION = 0.6;

// Fast-navigation rail: once the trail is this long, show a column of evenly
// spaced day markers so the user can jump instead of scrolling endlessly.
const SECTOR_MIN_DAYS = 100;
const SECTOR_COUNT = 10;

// Zig-zag column positions (fraction of screen width), cycled down the trail.
const X_LANES = [0.5, 0.66, 0.34, 0.6, 0.4, 0.66, 0.33, 0.5];

type LevelStatus = 'locked' | 'next' | 'today' | 'done';

type DayNote = { note: string; mood: string; time: string };
type DayDetail = {
  date: string;
  gambled: boolean;
  mood: string;
  note: string; // the latest note of the day
  time: string;
  older: DayNote[]; // the day's other notes, newest first
};

const noteTime = (iso: string) => clockTime(new Date(iso));

type Level = { level: number; status: LevelStatus; x: number; detail?: DayDetail };

// `pout`: the user is tap-spamming, so the mascot sulks.
type Toast = { kind: 'next' | 'locked'; id: number; pout: boolean } | null;

// 3+ taps on tomorrow/locked days within this window counts as tap-spamming.
const SPAM_TAPS = 3;
const SPAM_WINDOW_MS = 1500;

// "2026-07-07" → "Jul 7"
function shortDate(dateKey: string): string {
  return shortMonthDay(new Date(dateKey));
}

// One dotted connector between two consecutive nodes, drawn as its own small
// Svg. Rendering the whole trail as a single tall Svg crashes past Android's
// max canvas/texture size (~100+ day boards), so we tile it per segment.
function TrailSegment({ a, b }: { a: { x: number; y: number }; b: { x: number; y: number } }) {
  const M = 70; // horizontal margin for the curve's overshoot
  const left = Math.min(a.x, b.x) - M;
  const width = Math.abs(b.x - a.x) + 2 * M;
  const height = b.y - a.y;
  const ax = a.x - left;
  const bx = b.x - left;
  const d = `M ${ax} 0 C ${ax} ${LEVEL_GAP * 0.5}, ${bx} ${height - LEVEL_GAP * 0.5}, ${bx} ${height}`;
  return (
    <Svg style={{ position: 'absolute', left, top: a.y }} width={width} height={height} pointerEvents="none">
      <Path d={d} stroke="#b9cbdc" strokeWidth={3.5} strokeDasharray="1 11" strokeLinecap="round" fill="none" />
    </Svg>
  );
}

function LockIcon({ color }: { color: string }) {
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <Rect x="3" y="11" width="18" height="11" rx="2" />
      <Path d="M7 11V7a5 5 0 0 1 10 0v4" />
    </Svg>
  );
}

function ClockIcon({ color }: { color: string }) {
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <Circle cx="12" cy="12" r="9" />
      <Path d="M12 7v5l3 2" />
    </Svg>
  );
}

export default function JourneyMap({
  onSheetChange,
  active = true,
}: {
  onSheetChange?: (open: boolean) => void;
  // True while the Journey Map page is the one showing in the diary screen.
  active?: boolean;
}) {
  const router = useRouter();
  const reduced = useReducedMotion();
  const { diaryEntries, streak } = useAppContext();
  const [selected, setSelected] = useState<number | null>(null);
  const [showOlder, setShowOlder] = useState(false); // the selected day's other notes
  const [toast, setToast] = useState<Toast>(null);
  const [areaH, setAreaH] = useState(0);

  const today = todayKey();

  // One entry per logged day (newest first), built from the user's real diary.
  const days = useMemo(
    () =>
      Object.keys(diaryEntries)
        .sort((a, b) => b.localeCompare(a))
        .map((dateKey) => {
          const dayEntries = diaryEntries[dateKey];
          // Newest first, so the card leads with the latest note of the day.
          const sorted = [...dayEntries].sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''));
          const [latest, ...older] = sorted;
          const detail: DayDetail = {
            date: shortDate(dateKey),
            gambled: isSlipNote(dayEntries.map((e) => e.note).join(' ')),
            mood: latest.mood,
            note: latest.note,
            time: noteTime(latest.createdAt),
            older: older.map((e) => ({ note: e.note, mood: e.mood, time: noteTime(e.createdAt) })),
          };
          return { dateKey, detail };
        }),
    [diaryEntries],
  );

  const todayDetail = days.find((d) => d.dateKey === today)?.detail;
  const pastDays = useMemo(() => days.filter((d) => d.dateKey !== today), [days, today]);
  // Today's day number on the trail = days logged before today + 1.
  const todayLevel = pastDays.length + 1;
  const todayIndex = LOCKED_AHEAD + 1;

  const levels: Level[] = useMemo(() => {
    const out: Level[] = [];
    for (let k = LOCKED_AHEAD; k >= 1; k--) {
      out.push({ level: todayLevel + 1 + k, status: 'locked', x: 0 });
    }
    out.push({ level: todayLevel + 1, status: 'next', x: 0 });
    out.push({ level: todayLevel, status: 'today', x: 0, detail: todayDetail });
    pastDays.forEach((d, i) => out.push({ level: todayLevel - 1 - i, status: 'done', x: 0, detail: d.detail }));
    return out.map((l, i) => ({ ...l, x: X_LANES[i % X_LANES.length] }));
  }, [pastDays, todayDetail, todayLevel]);

  const mapHeight = TOP_PAD + (levels.length - 1) * LEVEL_GAP + BOTTOM_PAD + NODE;
  const points = useMemo(
    () => levels.map((l, i) => ({ x: l.x * SCREEN_W, y: TOP_PAD + i * LEVEL_GAP })),
    [levels],
  );
  const selectedLevel = levels.find((l) => l.level === selected);

  const nodeAnims = useMemo(() => levels.map(() => new Animated.Value(0)), [levels.length]);
  const wiggleAnims = useMemo(() => levels.map(() => new Animated.Value(0)), [levels.length]);
  const pulse = useRef(new Animated.Value(0)).current;
  const detailAnim = useRef(new Animated.Value(0)).current;
  const toastAnim = useRef(new Animated.Value(0)).current;
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tapTimes = useRef<number[]>([]);
  const scrollRef = useRef<ScrollView>(null);
  const didInitialScroll = useRef(false);

  // Long trails (100+ days) get a pinned jump-rail.
  const totalDays = days.length;
  const levelY = useMemo(() => {
    const m = new Map<number, number>();
    levels.forEach((l, i) => m.set(l.level, points[i].y));
    return m;
  }, [levels, points]);
  const sectors = useMemo(() => {
    if (totalDays < SECTOR_MIN_DAYS) return [];
    const anchors: number[] = [];
    for (let k = 0; k < SECTOR_COUNT; k++) {
      const day = Math.round(totalDays - (k * (totalDays - 1)) / (SECTOR_COUNT - 1));
      anchors.push(Math.max(1, day));
    }
    return [...new Set(anchors)];
  }, [totalDays]);
  const jumpToDay = (day: number) => {
    const y = levelY.get(day);
    if (y != null) scrollRef.current?.scrollTo({ y: Math.max(0, y - 130), animated: true });
  };

  // Today is always the "active" spot on the map: bring it into view.
  // Read through a ref so the focus effect below doesn't re-fire (and yank the
  // view) every time a background sync refreshes the diary data.
  // Today sits mid-screen so tomorrow clears the floating stats pill.
  const todayY = useRef(0);
  todayY.current = (points[todayIndex]?.y ?? 0) - Math.max(230, areaH / 2);
  const scrollToToday = (animated: boolean) => {
    scrollRef.current?.scrollTo({ y: Math.max(0, todayY.current), animated });
  };

  // First open: jump straight to today (no animation).
  const initialScroll = () => {
    if (didInitialScroll.current) return;
    didInitialScroll.current = true;
    scrollToToday(false);
  };

  // The first jump can land before the area height is known: re-center once it is.
  useEffect(() => { if (areaH > 0 && didInitialScroll.current) scrollToToday(false); }, [areaH]);

  // Coming back to the Diary tab (or sliding back from Diary Notes): glide
  // back to today, even if the user had scrolled up before leaving.
  useFocusEffect(
    useCallback(() => {
      if (didInitialScroll.current && active) scrollToToday(true);
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [active]),
  );

  useEffect(() => {
    if (reduced) {
      nodeAnims.forEach((a) => a.setValue(1));
      return;
    }
    const step = Math.max(10, Math.min(120, Math.floor(1400 / Math.max(1, nodeAnims.length))));
    Animated.stagger(
      step,
      nodeAnims.map((a) => Animated.spring(a, { toValue: 1, friction: 7, tension: 60, useNativeDriver: true })),
    ).start();
  }, [nodeAnims, reduced]);

  useEffect(() => {
    Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 1600, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0, duration: 1600, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
      ]),
    ).start();
  }, []);

  // Card enters with ease-out (240ms).
  useEffect(() => {
    onSheetChange?.(selected != null);
    if (selected != null) {
      detailAnim.setValue(0);
      Animated.timing(detailAnim, { toValue: 1, duration: 240, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
    }
  }, [selected]);

  // ...and exits faster with ease-in (160ms) before unmounting.
  const closeSheet = () => {
    Animated.timing(detailAnim, { toValue: 0, duration: 160, easing: Easing.in(Easing.cubic), useNativeDriver: true }).start(() =>
      setSelected(null),
    );
  };

  const showToast = (kind: 'next' | 'locked') => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
    const now = Date.now();
    tapTimes.current = [...tapTimes.current.filter((t) => now - t < SPAM_WINDOW_MS), now];
    setToast({ kind, id: now, pout: tapTimes.current.length >= SPAM_TAPS });
    toastAnim.setValue(0);
    Animated.timing(toastAnim, { toValue: 1, duration: 220, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
    toastTimer.current = setTimeout(() => {
      Animated.timing(toastAnim, { toValue: 0, duration: 150, easing: Easing.in(Easing.cubic), useNativeDriver: true }).start(() =>
        setToast(null),
      );
    }, 2200);
  };
  useEffect(() => () => { if (toastTimer.current) clearTimeout(toastTimer.current); }, []);

  // Locked: shake the lock left-right a few times (~300ms total).
  const wiggle = (i: number) => {
    if (reduced) return;
    const a = wiggleAnims[i];
    a.setValue(0);
    Animated.sequence(
      [1, -1, 0.7, -0.7, 0].map((v) =>
        Animated.timing(a, { toValue: v, duration: 60, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      ),
    ).start();
  };

  // Tomorrow: a small hop.
  const hop = (i: number) => {
    if (reduced) return;
    const a = wiggleAnims[i];
    a.setValue(0);
    Animated.sequence([
      Animated.timing(a, { toValue: 1, duration: 120, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      Animated.spring(a, { toValue: 0, friction: 4, tension: 120, useNativeDriver: true }),
    ]).start();
  };

  const onNodePress = (lvl: Level, i: number) => {
    if (lvl.status === 'locked') {
      if (selected != null) closeSheet();
      wiggle(i);
      showToast('locked');
    } else if (lvl.status === 'next') {
      hop(i);
      showToast('next');
    } else if (selected === lvl.level) {
      closeSheet();
    } else {
      setShowOlder(false);
      setSelected(lvl.level);
    }
  };

  const haloStyle = {
    opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.4, 0.1] }),
    transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.35] }) }],
  };
  const floatStyle = {
    transform: [{ translateY: pulse.interpolate({ inputRange: [0, 1], outputRange: [0, -4] }) }],
  };

  const boardHeight = Math.max(mapHeight, areaH);
  const cardMaxH = areaH > 0 ? areaH * CARD_MAX_FRACTION : undefined;

  const renderDoneBox = (lvl: Level, i: number, isToday: boolean) => {
    const d = lvl.detail!;
    return (
      <>
        <TouchableOpacity
          onPress={() => onNodePress(lvl, i)}
          activeOpacity={0.8}
          accessibilityRole="button"
          accessibilityLabel={`${isToday ? 'Today, ' : ''}Day ${lvl.level}, ${d.gambled ? 'gambled' : 'bet-free'}. Show details`}
          style={[styles.nodeDone, d.gambled ? styles.nodeSlip : styles.nodeClean, selected === lvl.level && styles.nodeSelected]}
        >
          <Text style={[styles.doneNum, { color: d.gambled ? SLIP.ink : Colors.white }]}>{lvl.level}</Text>
        </TouchableOpacity>
        <Text style={[styles.doneLabel, { color: d.gambled ? SLIP.label : Colors.secondaryDark }]}>
          {isToday ? 'TODAY' : d.gambled ? 'GAMBLED' : 'BET-FREE'}
        </Text>
      </>
    );
  };

  return (
    <View style={styles.wrapper} onLayout={(e) => setAreaH(e.nativeEvent.layout.height)}>
      <ScrollView
        ref={scrollRef}
        style={styles.scroll}
        showsVerticalScrollIndicator={false}
        onContentSizeChange={(_, h) => h > 0 && initialScroll()}
      >
        <View style={[styles.board, { height: boardHeight }]}>
          {points.slice(0, -1).map((a, i) => (
            <TrailSegment key={i} a={a} b={points[i + 1]} />
          ))}

          {levels.map((lvl, i) => {
            const { x, y } = points[i];
            const entrance = {
              opacity: nodeAnims[i],
              transform: [{ scale: nodeAnims[i].interpolate({ inputRange: [0, 1], outputRange: [0.5, 1] }) }],
            };
            return (
              <Animated.View key={`${lvl.status}-${lvl.level}`} style={[styles.nodeWrap, { left: x - NODE / 2, top: y - NODE / 2 }, entrance]}>
                {lvl.status === 'locked' && (
                  <>
                    <TouchableOpacity
                      onPress={() => onNodePress(lvl, i)}
                      activeOpacity={0.85}
                      style={styles.nodeLocked}
                      accessibilityRole="button"
                      accessibilityLabel={`Day ${lvl.level}, locked`}
                    >
                      <Animated.View
                        style={{
                          transform: [{ rotate: wiggleAnims[i].interpolate({ inputRange: [-1, 1], outputRange: ['-16deg', '16deg'] }) }],
                        }}
                      >
                        <LockIcon color={Colors.textLight} />
                      </Animated.View>
                    </TouchableOpacity>
                    <Text style={styles.lockedLabel}>DAY {lvl.level}</Text>
                  </>
                )}

                {lvl.status === 'next' && (
                  <>
                    <Animated.View
                      style={{ transform: [{ translateY: wiggleAnims[i].interpolate({ inputRange: [0, 1], outputRange: [0, -8] }) }] }}
                    >
                      <TouchableOpacity
                        onPress={() => onNodePress(lvl, i)}
                        activeOpacity={0.85}
                        style={[styles.nodeLocked, styles.nodeNext]}
                        accessibilityRole="button"
                        accessibilityLabel="Tomorrow. Come back tomorrow for your check-in"
                      >
                        <ClockIcon color={Colors.primary} />
                      </TouchableOpacity>
                    </Animated.View>
                    <Text style={[styles.lockedLabel, { color: Colors.primary, width: NODE * 2, textAlign: 'center' }]} numberOfLines={1}>TOMORROW</Text>
                  </>
                )}

                {lvl.status === 'today' && (
                  <>
                    <View style={styles.hereBadge}>
                      <Text style={styles.hereText}>YOU ARE HERE</Text>
                    </View>
                    <Animated.View style={[styles.mascotWrap, floatStyle]} pointerEvents="none">
                      <Mascot />
                    </Animated.View>
                    <Animated.View
                      style={[
                        styles.halo,
                        lvl.detail && { backgroundColor: (lvl.detail.gambled ? SLIP.fill : Colors.secondary) + '59' },
                        haloStyle,
                      ]}
                      pointerEvents="none"
                    />
                    {lvl.detail ? (
                      renderDoneBox(lvl, i, true)
                    ) : (
                      <>
                        <TouchableOpacity
                          onPress={() => onNodePress(lvl, i)}
                          activeOpacity={0.85}
                          style={[styles.nodeCurrentOuter, selected === lvl.level && styles.nodeCurrentSelected]}
                          accessibilityRole="button"
                          accessibilityLabel={`Today, day ${lvl.level}. Not checked in yet. Tap to check in`}
                        >
                          <View style={styles.nodeCurrent}>
                            <Text style={styles.currentNum}>{lvl.level}</Text>
                          </View>
                        </TouchableOpacity>
                        <Text style={[styles.doneLabel, { color: Colors.primaryDark }]}>CHECK IN</Text>
                      </>
                    )}
                  </>
                )}

                {lvl.status === 'done' && lvl.detail && renderDoneBox(lvl, i, false)}
              </Animated.View>
            );
          })}

          <View style={styles.captionWrap} pointerEvents="none">
            <Text style={styles.caption}>Every step counts</Text>
          </View>
        </View>
      </ScrollView>

      {sectors.length > 0 && (
        <View style={styles.sectorRail}>
          {sectors.map((day) => (
            <TouchableOpacity
              key={day}
              style={[styles.sectorPill, day === 1 && styles.sectorPillEnd]}
              onPress={() => jumpToDay(day)}
              activeOpacity={0.7}
              accessibilityRole="button"
              accessibilityLabel={day === 1 ? 'Jump to day 1' : `Jump to day ${day}`}
            >
              <Text style={[styles.sectorText, day === 1 && styles.sectorTextEnd]}>{day}</Text>
            </TouchableOpacity>
          ))}
        </View>
      )}

      {/* Pinned overlays */}
      <View style={styles.pinnedTop} pointerEvents="none">
        <View style={styles.progressChip}>
          <Text style={styles.progressText}>
            {days.length} day{days.length === 1 ? '' : 's'} logged · {streak}-day streak
          </Text>
        </View>
        <View style={styles.legendRow}>
          <View style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: Colors.secondary }]} />
            <Text style={styles.legendText}>Bet-free</Text>
          </View>
          <View style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: SLIP.fill }]} />
            <Text style={styles.legendText}>Gambled</Text>
          </View>
        </View>
      </View>

      {/* Tap feedback for tomorrow / locked days */}
      {toast && (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.toast,
            {
              opacity: toastAnim,
              transform: [{ translateY: toastAnim.interpolate({ inputRange: [0, 1], outputRange: [-8, 0] }) }],
            },
          ]}
          accessibilityLiveRegion="polite"
        >
          {toast.kind === 'locked' ? (
            <>
              <Mascot size={36} expression={toast.pout ? 'pouting' : 'happy'} interactive={false} />
              <View style={{ flexShrink: 1 }}>
                <Text style={styles.toastTitle}>It&apos;s locked</Text>
                <Text style={styles.toastBody}>Keep checking in daily to unlock this day.</Text>
              </View>
            </>
          ) : (
            <>
              <Mascot size={36} expression={toast.pout ? 'pouting' : 'happy'} interactive={false} />
              <View style={{ flexShrink: 1 }}>
                <Text style={styles.toastTitle}>Come back tomorrow</Text>
                <Text style={styles.toastBody}>Tomorrow&apos;s check-in opens then.</Text>
              </View>
            </>
          )}
        </Animated.View>
      )}

      {/* Day card - capped height so the map always stays visible behind it */}
      {selectedLevel && (selectedLevel.status === 'today' || selectedLevel.status === 'done') && (
        <Animated.View
          style={[
            styles.detailCard,
            cardMaxH ? { maxHeight: cardMaxH } : null,
            {
              opacity: detailAnim,
              transform: [{ translateY: detailAnim.interpolate({ inputRange: [0, 1], outputRange: [24, 0] }) }],
            },
          ]}
        >
          <View style={styles.detailHeader}>
            <Text style={styles.detailTitle}>Day {selectedLevel.level}</Text>
            <Text style={styles.detailDate}>
              {selectedLevel.status === 'today' ? 'Today' : selectedLevel.detail?.date}
            </Text>
            <TouchableOpacity onPress={closeSheet} hitSlop={10} accessibilityRole="button" accessibilityLabel="Close">
              <IconX size={15} color={Colors.textMuted} />
            </TouchableOpacity>
          </View>

          {selectedLevel.detail ? (
            <>
              <View style={[styles.statusChip, selectedLevel.detail.gambled ? styles.statusChipSlip : styles.statusChipClean]}>
                {!selectedLevel.detail.gambled && <IconLeaf size={12} color={Colors.secondaryDark} />}
                <Text style={[styles.statusChipText, { color: selectedLevel.detail.gambled ? SLIP.ink : Colors.secondaryDark }]}>
                  {selectedLevel.detail.gambled ? 'Gambled that day' : 'Bet-free day'}
                </Text>
              </View>

              <View style={styles.detailRow}>
                <Text style={styles.detailRowLabel}>Mood</Text>
                <Text style={styles.detailRowValue}>{selectedLevel.detail.mood}</Text>
              </View>

              <ScrollView style={styles.noteScroll} contentContainerStyle={{ paddingBottom: 2 }} showsVerticalScrollIndicator nestedScrollEnabled>
                {selectedLevel.detail.older.length > 0 && (
                  <Text style={styles.noteMeta}>Latest note · {selectedLevel.detail.time}</Text>
                )}
                <ExpandableText key={selectedLevel.level} text={`"${selectedLevel.detail.note}"`} style={styles.detailNote} />

                {/* More than one note that day: say how many, open them on tap */}
                {selectedLevel.detail.older.length > 0 && (
                  <>
                    <Pressable
                      onPress={() => setShowOlder((v) => !v)}
                      style={({ pressed }) => [styles.moreNotes, pressed && { opacity: 0.6 }]}
                      accessibilityRole="button"
                      accessibilityState={{ expanded: showOlder }}
                    >
                      <Text style={styles.moreNotesText}>
                        {showOlder
                          ? 'Hide earlier notes'
                          : `${selectedLevel.detail.older.length} more ${selectedLevel.detail.older.length === 1 ? 'note' : 'notes'} from this day`}
                      </Text>
                      <View style={{ transform: [{ rotate: showOlder ? '-90deg' : '90deg' }] }}>
                        <IconChevronRight size={14} color={Colors.primaryDark} />
                      </View>
                    </Pressable>
                    {showOlder &&
                      selectedLevel.detail.older.map((n, i) => (
                        <View key={i} style={styles.olderNote}>
                          <Text style={styles.noteMeta}>
                            {n.time} · {n.mood}
                          </Text>
                          <ExpandableText text={`"${n.note}"`} style={styles.detailNote} />
                        </View>
                      ))}
                  </>
                )}
              </ScrollView>

              <Text style={styles.detailFooter}>
                {selectedLevel.detail.gambled
                  ? 'A slip you log is awareness gained - tomorrow counts.'
                  : "One day at a time - it's working."}
              </Text>
            </>
          ) : (
            <>
              <Text style={styles.promptText}>You haven&apos;t checked in today yet. It only takes a moment.</Text>
              <TouchableOpacity
                onPress={() => {
                  closeSheet();
                  router.navigate('/(tabs)/home');
                }}
                activeOpacity={0.85}
                style={styles.promptBtn}
                accessibilityRole="button"
                accessibilityLabel="Check in now"
              >
                <Text style={styles.promptBtnText}>Check in now</Text>
              </TouchableOpacity>
            </>
          )}
        </Animated.View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { flex: 1, backgroundColor: Colors.bg },
  scroll: { flex: 1 },
  board: { width: '100%', backgroundColor: Colors.bg },

  // Fast-navigation rail
  sectorRail: { position: 'absolute', right: 6, top: 90, bottom: 100, justifyContent: 'space-between', alignItems: 'center' },
  sectorPill: {
    minWidth: 36,
    paddingHorizontal: 7,
    paddingVertical: 5,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.95)',
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    shadowColor: '#22303e',
    shadowOpacity: 0.08,
    shadowRadius: 5,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  sectorPillEnd: { backgroundColor: Colors.primary, borderColor: Colors.primaryDark },
  sectorText: { fontSize: 11, fontWeight: '800', color: Colors.primaryDark },
  sectorTextEnd: { color: Colors.white },
  nodeWrap: { position: 'absolute', width: NODE, alignItems: 'center' },

  pinnedTop: { position: 'absolute', top: 12, left: 0, right: 0, alignItems: 'center', gap: 6 },
  progressChip: {
    backgroundColor: 'rgba(226,242,234,0.95)',
    borderWidth: 1,
    borderColor: 'rgba(122,184,154,0.4)',
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  progressText: { fontSize: 11, fontWeight: '600', color: Colors.secondaryDark, letterSpacing: 0.4 },
  legendRow: { flexDirection: 'row', gap: 8 },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(255,255,255,0.9)',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  legendDot: { width: 8, height: 8, borderRadius: 4 },
  legendText: { fontSize: 10, fontWeight: '600', color: Colors.textMuted },

  // Locked / tomorrow
  nodeLocked: {
    width: NODE,
    height: NODE,
    borderRadius: 18,
    backgroundColor: Colors.bgCard,
    borderWidth: 1.5,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.05,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  nodeNext: { borderStyle: 'dashed', borderColor: Colors.primaryLight, borderWidth: 2 },
  lockedLabel: { marginTop: 8, fontSize: 11, fontWeight: '700', color: Colors.textLight, letterSpacing: 1.5 },

  // Today
  hereBadge: {
    position: 'absolute',
    top: -78,
    width: 118,
    left: (NODE - 118) / 2,
    alignItems: 'center',
    backgroundColor: Colors.primary,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 5,
    zIndex: 3,
    shadowColor: Colors.primary,
    shadowOpacity: 0.35,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 4,
  },
  hereText: { color: '#fff', fontSize: 10, fontWeight: '800', letterSpacing: 1 },
  mascotWrap: { position: 'absolute', top: -46, width: 54, left: (NODE - 54) / 2, zIndex: 2 },
  halo: {
    position: 'absolute',
    width: NODE + 24,
    height: NODE + 24,
    left: -12,
    top: -12,
    borderRadius: 28,
    backgroundColor: 'rgba(91,155,213,0.28)',
  },
  nodeCurrentOuter: {
    borderRadius: 24,
    padding: 4,
    borderWidth: 1.5,
    borderColor: 'rgba(91,155,213,0.45)',
    backgroundColor: 'rgba(91,155,213,0.08)',
  },
  nodeCurrentSelected: { borderColor: Colors.primaryDark, borderWidth: 2.5 },
  nodeCurrent: {
    width: NODE,
    height: NODE,
    borderRadius: 18,
    backgroundColor: Colors.bgCard,
    borderWidth: 2.5,
    borderColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: Colors.primary,
    shadowOpacity: 0.35,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  currentNum: { fontSize: 22, fontWeight: '800', color: Colors.primaryDark },

  // Done (base + per-outcome variants)
  nodeDone: {
    width: NODE,
    height: NODE,
    borderRadius: 18,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    shadowOpacity: 0.35,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 3 },
    elevation: 4,
  },
  nodeClean: { backgroundColor: Colors.secondary, borderColor: Colors.secondaryDark, shadowColor: Colors.secondary },
  nodeSlip: { backgroundColor: SLIP.fill, borderColor: SLIP.border, shadowColor: SLIP.fill },
  nodeSelected: { borderWidth: 3, borderColor: Colors.primaryDark },
  doneNum: { fontSize: 20, fontWeight: '800' },
  doneLabel: { marginTop: 8, fontSize: 10, fontWeight: '800', letterSpacing: 1.5 },

  captionWrap: { position: 'absolute', bottom: 22, left: 0, right: 0, alignItems: 'center' },
  caption: { fontSize: 12, color: Colors.textLight, letterSpacing: 0.5, fontStyle: 'italic' },

  // Toast (tomorrow / locked)
  toast: {
    position: 'absolute',
    top: 84,
    alignSelf: 'center',
    maxWidth: SCREEN_W - 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: Colors.bgCard,
    borderRadius: 16,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: Colors.border,
    shadowColor: '#22303e',
    shadowOpacity: 0.14,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 10,
  },
  toastTitle: { fontSize: 14, fontWeight: '700', color: Colors.text },
  toastBody: { fontSize: 12, color: Colors.textMuted, marginTop: 1 },

  // Day card
  detailCard: {
    position: 'absolute',
    left: 12,
    right: 12,
    bottom: 12,
    backgroundColor: '#FFFDF8',
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: '#F1E8E2',
    shadowColor: '#6b5b4a',
    shadowOpacity: 0.18,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 12,
  },
  detailHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10 },
  detailTitle: { fontSize: 16, fontWeight: '700', color: Colors.text },
  detailDate: { flex: 1, fontSize: 12, color: Colors.textLight },
  statusChip: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderWidth: 1,
    marginBottom: 12,
  },
  statusChipClean: { backgroundColor: 'rgba(122,184,154,0.15)', borderColor: 'rgba(122,184,154,0.4)' },
  statusChipSlip: { backgroundColor: SLIP.chipBg, borderColor: SLIP.chipBorder },
  statusChipText: { fontSize: 12, fontWeight: '700' },
  detailRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  detailRowLabel: { fontSize: 13, color: Colors.textMuted },
  detailRowValue: { fontSize: 13, fontWeight: '600', color: Colors.text },
  noteScroll: { flexShrink: 1, marginBottom: 10 },
  detailNote: {
    fontFamily: SERIF,
    fontSize: 14.5,
    color: '#2c2620',
    lineHeight: 22,
    borderLeftWidth: 3,
    borderLeftColor: '#E4D6C3',
    paddingLeft: 12,
  },
  noteMeta: { fontSize: 11.5, fontWeight: '700', color: Colors.textMuted, letterSpacing: 0.3, marginBottom: 6 },
  moreNotes: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 4, minHeight: 40, marginTop: 6 },
  moreNotesText: { fontSize: 13, fontWeight: '700', color: Colors.primaryDark },
  olderNote: { marginTop: 10 },
  detailFooter: { fontSize: 12, color: Colors.secondaryDark, fontWeight: '600' },
  promptText: { fontSize: 14, color: Colors.textMuted, lineHeight: 20, marginBottom: 14 },
  promptBtn: { backgroundColor: Colors.primary, borderRadius: 14, paddingVertical: 13, alignItems: 'center' },
  promptBtnText: { color: Colors.white, fontSize: 15, fontWeight: '700' },
});
