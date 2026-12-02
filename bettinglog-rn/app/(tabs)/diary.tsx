import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  Pressable,
  TextInput,
  StyleSheet,
  Animated,
  Easing,
  Platform,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Path } from 'react-native-svg';
import { Colors } from '@/constants/colors';
import { MOOD_COLOR } from '@/constants/moods';
import JourneyMap from '@/components/diary/JourneyMap';
import ExpandableText from '@/components/ui/ExpandableText';
import MoodPicker, { MOODS } from '@/components/ui/MoodPicker';
import { useAppContext } from '@/hooks/useAppContext';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { daysBetween, clockTime, weekdayMonthDay } from '@/utils/date';
import { isSlipNote } from '@/utils/diary';
import type { DiaryEntry } from '@/types/diary';
import {
  IconFlame,
  IconSprout,
  IconPencil,
  IconPlus,
  IconFaceOkay,
  IconFaceLow,
} from '@/components/ui/icons';

type MoodIcon = React.ComponentType<{ size?: number; color?: string }>;

// Icon for any mood label we might have stored (incl. legacy "Low"/"Neutral").
const MOOD_ICON: Record<string, MoodIcon> = {
  ...Object.fromEntries(MOODS.map((m) => [m.label, m.Icon])),
  Low: IconFaceLow,
  Neutral: IconFaceOkay,
};
const moodMeta = (label: string) =>
  MOOD_COLOR[label]
    ? { Icon: MOOD_ICON[label] ?? IconPencil, accent: MOOD_COLOR[label] }
    : { Icon: IconPencil, accent: Colors.primaryDark };


// Serif body gives the notes a warm, handwritten-journal feel (Soft UI /
// wellness direction). RN maps 'serif' to Noto Serif on Android; Georgia on iOS.
const SERIF = Platform.OS === 'ios' ? 'Georgia' : 'serif';

// Just the clock time, e.g. "9:41 AM" - the day is shown as a group header now.
function timeOf(entry: DiaryEntry): string {
  return clockTime(new Date(entry.createdAt || entry.date));
}

// "Today" / "Yesterday" / "Wednesday, July 9" - the date-group header label.
function dayLabelOf(entry: DiaryEntry): string {
  const d = new Date(entry.createdAt || entry.date);
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);
  if (d.toDateString() === today.toDateString()) return 'Today';
  if (d.toDateString() === yesterday.toDateString()) return 'Yesterday';
  return weekdayMonthDay(d);
}

// One diary note, styled as a warm paper card with a mood avatar and serif body.
// Eases in with a small staggered rise so the feed feels alive, not static.
const EntryItem = React.memo(function EntryItem({ entry, index }: { entry: DiaryEntry; index: number }) {
  const meta = moodMeta(entry.mood);
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.sequence([
      Animated.delay(Math.min(index, 8) * 55),
      Animated.spring(v, { toValue: 1, friction: 8, tension: 80, useNativeDriver: true }),
    ]).start();
  }, []);
  return (
    <Animated.View
      style={{
        opacity: v,
        transform: [
          { translateY: v.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) },
          { scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.97, 1] }) },
        ],
      }}
    >
      <View style={styles.paperCard}>
        <View style={[styles.moodAvatar, { backgroundColor: meta.accent + '24' }]}>
          <meta.Icon size={22} color={meta.accent} />
        </View>
        <View style={{ flex: 1 }}>
          <View style={styles.paperTop}>
            <View style={styles.moodLabelRow}>
              <View style={[styles.moodDot, { backgroundColor: meta.accent }]} />
              <Text style={[styles.moodName, { color: meta.accent }]}>{entry.mood}</Text>
            </View>
            <Text style={styles.paperTime}>{timeOf(entry)}</Text>
          </View>
          <ExpandableText text={entry.note} style={styles.paperNote} />
        </View>
      </View>
    </Animated.View>
  );
});

export default function DiaryScreen() {
  const { diaryEntries, addDiaryEntry, streak } = useAppContext();

  const [selectedMood, setSelectedMood] = useState<number | null>(null);
  const [entryText, setEntryText] = useState('');
  const [showCompose, setShowCompose] = useState(false);
  const [saving, setSaving] = useState(false);
  const [view, setView] = useState<'map' | 'notes'>('map');

  // Flatten the date-grouped entries into a single list, newest first.
  const entries: DiaryEntry[] = React.useMemo(
    () =>
      Object.values(diaryEntries)
        .flat()
        .sort((a, b) => (b.createdAt || b.date).localeCompare(a.createdAt || a.date)),
    [diaryEntries],
  );

  // Group the newest-first entries under day headers ("Today" / date), keeping
  // order so the feed reads as a running journal.
  const groupedEntries = React.useMemo(() => {
    const groups: { label: string; items: DiaryEntry[] }[] = [];
    for (const entry of entries) {
      const label = dayLabelOf(entry);
      const last = groups[groups.length - 1];
      if (last && last.label === label) last.items.push(entry);
      else groups.push({ label, items: [entry] });
    }
    return groups;
  }, [entries]);

  // Highest bet-free run on record. The Home streak counts daily and resets
  // to zero after a slip; this pill remembers the personal best instead.
  const bestStreak = React.useMemo(() => {
    const cleanKeys = Object.keys(diaryEntries)
      .filter((k) => !isSlipNote(diaryEntries[k].map((e) => e.note).join(' ')))
      .sort();
    let best = 0;
    let run = 0;
    let prev: string | null = null;
    for (const k of cleanKeys) {
      run = prev !== null && daysBetween(prev, k) === 1 ? run + 1 : 1;
      if (run > best) best = run;
      prev = k;
    }
    return Math.max(best, streak);
  }, [diaryEntries, streak]);

  const { width: W } = useWindowDimensions();
  const reduced = useReducedMotion();
  // Pager scroll offset (0 = Journey Map, W = Diary Notes). The toggle's pill
  // tracks it, so it follows the finger while swiping.
  const pagerRef = useRef<ScrollView>(null);
  const scrollX = useRef(new Animated.Value(0)).current;
  const composeAnim = useRef(new Animated.Value(0)).current;
  const fabVis = useRef(new Animated.Value(1)).current;
  const fabPress = useRef(new Animated.Value(0)).current;
  const ripple = useRef(new Animated.Value(0)).current;
  const [trackW, setTrackW] = useState(0);
  const [sheetOpen, setSheetOpen] = useState(false);

  // Compose card gently eases in when opened.
  useEffect(() => {
    Animated.timing(composeAnim, {
      toValue: showCompose ? 1 : 0,
      duration: 220,
      easing: Easing.out(Easing.ease),
      useNativeDriver: true,
    }).start();
  }, [showCompose]);

  // Toggle tap: slide the pager to the chosen page.
  const switchView = (next: 'map' | 'notes') => {
    if (next === view) return;
    setView(next);
    pagerRef.current?.scrollTo({ x: next === 'notes' ? W : 0, animated: !reduced });
  };

  // While a Journey Map card is open the pencil steps aside, so the card is
  // never covered by it. Exit is faster than entry.
  const fabHidden = sheetOpen && view === 'map';
  useEffect(() => {
    Animated.timing(fabVis, {
      toValue: fabHidden ? 0 : 1,
      duration: fabHidden ? 150 : 220,
      easing: fabHidden ? Easing.in(Easing.cubic) : Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [fabHidden]);

  // Pencil: a ripple ring keeps spreading outward to invite a new entry.
  useEffect(() => {
    if (reduced) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(ripple, { toValue: 1, duration: 1400, easing: Easing.out(Easing.quad), useNativeDriver: true }),
        Animated.delay(500),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [reduced]);

  // Pencil press: a quick squeeze.
  const onFabPressIn = () => {
    Animated.timing(fabPress, { toValue: 1, duration: 100, useNativeDriver: true }).start();
  };
  const onFabPressOut = () => {
    Animated.timing(fabPress, { toValue: 0, duration: 140, useNativeDriver: true }).start();
  };

  const pillW = trackW > 0 ? (trackW - 8) / 2 : 0;

  // The floating button jumps to the notes view and opens the composer.
  const openCompose = () => {
    switchView('notes');
    setShowCompose(true);
  };

  // Persist the note to the diary (Supabase via the app provider), then reset
  // and close the compose card. The new entry shows up in the list on refresh.
  const handleSave = async () => {
    if (!entryText.trim() || saving) return;
    setSaving(true);
    try {
      const mood = selectedMood !== null ? MOODS[selectedMood].label : 'Okay';
      await addDiaryEntry(mood, entryText.trim());
      setShowCompose(false);
      setEntryText('');
      setSelectedMood(null);
    } finally {
      setSaving(false);
    }
  };

  return (
    <SafeAreaView style={styles.root}>
      <View style={styles.content}>
        {/* Header */}
        <LinearGradient colors={Colors.headerGradient} style={styles.header} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}>
          <View style={styles.headerRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>My Diary</Text>
              <Text style={styles.subtitle}>Your private reflection space</Text>
            </View>
            {/* A plain stat, not a button - no box, no press affordance. */}
            <View style={styles.streakStat} accessible accessibilityLabel={`Best streak: ${bestStreak} days`}>
              <View style={styles.streakRow}>
                <IconFlame size={16} color="#d99a3a" />
                <Text style={styles.streakNum}>{bestStreak}</Text>
              </View>
              <Text style={styles.streakCaption}>best streak</Text>
            </View>
          </View>
        </LinearGradient>

        {/* Journey Map / Diary Notes toggle - the white pill slides with the page */}
        <View style={styles.viewToggleRow}>
          <View style={styles.toggleTrack} onLayout={(e) => setTrackW(e.nativeEvent.layout.width)}>
          {pillW > 0 && (
            <Animated.View
              pointerEvents="none"
              style={[
                styles.togglePill,
                { width: pillW, transform: [{ translateX: scrollX.interpolate({ inputRange: [0, W], outputRange: [0, pillW + 8], extrapolate: 'clamp' }) }] },
              ]}
            />
          )}
          <TouchableOpacity
            onPress={() => switchView('map')}
            style={styles.viewToggleBtn}
            activeOpacity={0.8}
            accessibilityRole="tab"
            accessibilityState={{ selected: view === 'map' }}
            accessibilityLabel="Journey Map"
          >
            <Svg width={15} height={15} viewBox="0 0 24 24" fill="none" stroke={view === 'map' ? Colors.primaryDark : Colors.textMuted} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <Path d="M1 6v16l7-4 8 4 7-4V2l-7 4-8-4-7 4z" />
              <Path d="M8 2v16" />
              <Path d="M16 6v16" />
            </Svg>
            <Text style={[styles.viewToggleText, view === 'map' && styles.viewToggleTextActive]}>Journey Map</Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => switchView('notes')}
            style={styles.viewToggleBtn}
            activeOpacity={0.8}
            accessibilityRole="tab"
            accessibilityState={{ selected: view === 'notes' }}
            accessibilityLabel="Diary Notes"
          >
            <Svg width={15} height={15} viewBox="0 0 24 24" fill="none" stroke={view === 'notes' ? Colors.primaryDark : Colors.textMuted} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <Path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z" />
              <Path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z" />
            </Svg>
            <Text style={[styles.viewToggleText, view === 'notes' && styles.viewToggleTextActive]}>Diary Notes</Text>
          </TouchableOpacity>
          </View>
        </View>

        {/* Two pages side by side: swipe left/right, or tap the toggle. */}
        <Animated.ScrollView
          ref={pagerRef}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          scrollEventThrottle={16}
          onScroll={Animated.event([{ nativeEvent: { contentOffset: { x: scrollX } } }], { useNativeDriver: true })}
          onMomentumScrollEnd={(e) => setView(e.nativeEvent.contentOffset.x > W / 2 ? 'notes' : 'map')}
          style={styles.pager}
        >
        <View style={{ width: W }} importantForAccessibility={view === 'map' ? 'auto' : 'no-hide-descendants'}>
          <JourneyMap onSheetChange={setSheetOpen} active={view === 'map'} />
        </View>
        <View style={{ width: W }} importantForAccessibility={view === 'notes' ? 'auto' : 'no-hide-descendants'}>
        <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
          {/* Compose panel */}
          {showCompose && (
            <Animated.View
              style={[
                styles.composeCard,
                {
                  opacity: composeAnim,
                  transform: [{ translateY: composeAnim.interpolate({ inputRange: [0, 1], outputRange: [-10, 0] }) }],
                },
              ]}
            >
              <Text style={styles.composeTitle}>How are you feeling?</Text>

              {/* Mood selector */}
              <MoodPicker value={selectedMood} onChange={setSelectedMood} style={{ marginBottom: 16 }} />

              <TextInput
                style={styles.textarea}
                value={entryText}
                onChangeText={setEntryText}
                placeholder="What's on your mind? Write freely, without judgment..."
                placeholderTextColor={Colors.textLight}
                multiline
                numberOfLines={5}
                textAlignVertical="top"
              />

              <View style={styles.composeBtns}>
                <TouchableOpacity
                  onPress={() => setShowCompose(false)}
                  style={styles.cancelBtn}
                  activeOpacity={0.7}
                  accessibilityRole="button"
                  accessibilityLabel="Cancel entry"
                >
                  <Text style={styles.cancelText}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={handleSave}
                  disabled={!entryText.trim() || saving}
                  style={{ flex: 2 }}
                  activeOpacity={0.85}
                  accessibilityRole="button"
                  accessibilityLabel="Save entry"
                  accessibilityState={{ disabled: !entryText.trim() || saving }}
                >
                  <LinearGradient
                    colors={entryText.trim() ? [Colors.secondaryDark, Colors.secondary] : [Colors.border, Colors.border]}
                    style={styles.saveBtn}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                  >
                    <Text style={[styles.saveText, !entryText.trim() && { color: Colors.textLight }]}>
                      {saving ? 'Saving…' : 'Save Entry'}
                    </Text>
                  </LinearGradient>
                </TouchableOpacity>
              </View>
            </Animated.View>
          )}

          {/* Past entries */}
          <View style={styles.sectionRow}>
            <Text style={styles.sectionTitle}>Past Entries</Text>
            <View style={styles.countChip}>
              <Text style={styles.countChipText}>{entries.length}</Text>
            </View>
          </View>

          {entries.length === 0 ? (
            <View style={styles.emptyCard}>
              <View style={styles.emptyIcon}>
                <IconSprout size={32} color={Colors.secondaryDark} />
              </View>
              <Text style={styles.emptyTitle}>Your story starts here</Text>
              <Text style={styles.emptyText}>
                Tap the pencil to write your first reflection. Notes you add on the
                Home check-in land here too.
              </Text>
            </View>
          ) : (
            groupedEntries.map((group, gi) => (
              <View key={group.label} style={gi > 0 ? styles.dayGroup : undefined}>
                <View style={styles.dayHeader}>
                  <Text style={styles.dayHeaderText}>{group.label}</Text>
                  <View style={styles.dayHeaderLine} />
                  <Text style={styles.dayHeaderCount}>
                    {group.items.length} {group.items.length === 1 ? 'note' : 'notes'}
                  </Text>
                </View>
                {group.items.map((entry, i) => (
                  <EntryItem key={entry.id} entry={entry} index={i} />
                ))}
              </View>
            ))
          )}
        </ScrollView>
          {/* Soft edge fades on the scrollable notes list */}
          <LinearGradient pointerEvents="none" colors={[Colors.bg, 'rgba(240,244,248,0)']} style={styles.fadeTop} />
          <LinearGradient pointerEvents="none" colors={['rgba(240,244,248,0)', Colors.bg]} style={styles.fadeBottom} />
        </View>
        </Animated.ScrollView>
      </View>

      {/* Floating compose button - continuous ripple; steps aside while a
          Journey Map card is open so it never covers the card. */}
      <Animated.View
        pointerEvents={fabHidden ? 'none' : 'auto'}
        style={[
          styles.fab,
          { opacity: fabVis, transform: [{ scale: fabVis.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) }] },
        ]}
      >
        <Animated.View
          pointerEvents="none"
          style={[
            styles.fabRipple,
            {
              opacity: ripple.interpolate({ inputRange: [0, 1], outputRange: [0.35, 0] }),
              transform: [{ scale: ripple.interpolate({ inputRange: [0, 1], outputRange: [1, 2.1] }) }],
            },
          ]}
        />
        <Pressable
          onPressIn={onFabPressIn}
          onPressOut={onFabPressOut}
          onPress={openCompose}
          accessibilityRole="button"
          accessibilityLabel="Write a new diary entry"
        >
          <Animated.View style={{ transform: [{ scale: fabPress.interpolate({ inputRange: [0, 1], outputRange: [1, 0.9] }) }] }}>
            <LinearGradient colors={[Colors.primaryDark, Colors.primary]} style={styles.fabInner} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}>
              <IconPencil size={22} color={Colors.white} />
            </LinearGradient>
            <View style={styles.fabPlus}>
              <IconPlus size={12} color={Colors.primaryDark} strokeWidth={3.5} />
            </View>
          </Animated.View>
        </Pressable>
      </Animated.View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.bg },
  content: { flex: 1 },
  header: { padding: 24, paddingTop: 16, borderBottomLeftRadius: 28, borderBottomRightRadius: 28 },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { fontSize: 22, fontWeight: '700', color: Colors.text },
  subtitle: { fontSize: 13, color: Colors.textMuted, marginTop: 4 },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  // Best streak - plain text stat (no container, so it doesn't read as a button)
  streakStat: { alignItems: 'flex-end' },
  streakRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  streakNum: { fontSize: 20, fontWeight: '800', color: '#92400e' },
  streakCaption: { fontSize: 11, fontWeight: '600', color: Colors.textMuted, marginTop: 1 },
  fab: { position: 'absolute', right: 20, bottom: 22, width: 58, height: 58 },
  fabRipple: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: Colors.primary,
  },
  fabInner: {
    width: 58,
    height: 58,
    borderRadius: 29,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: Colors.primaryDark,
    shadowOpacity: 0.4,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 8,
  },
  fabPlus: {
    position: 'absolute',
    top: -2,
    right: -2,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: Colors.white,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: Colors.bg,
  },
  fadeTop: { position: 'absolute', top: 0, left: 0, right: 0, height: 16 },
  fadeBottom: { position: 'absolute', bottom: 0, left: 0, right: 0, height: 30 },
  viewToggleRow: { paddingHorizontal: 20, paddingVertical: 12 },
  toggleTrack: { flexDirection: 'row', gap: 8 },
  togglePill: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    borderRadius: 14,
    backgroundColor: Colors.bgCard,
    shadowColor: '#000',
    shadowOpacity: 0.08,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  viewToggleBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingVertical: 11,
    borderRadius: 14,
  },
  pager: { flex: 1 },
  viewToggleText: { fontSize: 13, fontWeight: '600', color: Colors.textMuted },
  viewToggleTextActive: { color: Colors.primaryDark, fontWeight: '700' },
  body: { padding: 24, gap: 12, paddingBottom: 100 },
  composeCard: {
    backgroundColor: Colors.bgCard,
    borderRadius: 20,
    padding: 20,
    borderWidth: 1,
    borderColor: Colors.primaryLight,
    shadowColor: '#000',
    shadowOpacity: 0.08,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
  },
  composeTitle: { fontSize: 15, fontWeight: '700', color: Colors.text, marginBottom: 14 },
  textarea: {
    padding: 14,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: Colors.border,
    backgroundColor: Colors.bg,
    fontSize: 15,
    color: Colors.text,
    minHeight: 100,
    lineHeight: 22,
  },
  composeBtns: { flexDirection: 'row', gap: 10, marginTop: 12 },
  cancelBtn: {
    flex: 1,
    paddingVertical: 13,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelText: { fontSize: 14, fontWeight: '600', color: Colors.textMuted },
  saveBtn: { paddingVertical: 13, borderRadius: 12, alignItems: 'center' },
  saveText: { fontSize: 14, fontWeight: '600', color: Colors.white },
  sectionRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 },
  sectionTitle: { fontSize: 15, fontWeight: '700', color: Colors.text },
  countChip: { backgroundColor: 'rgba(91,155,213,0.12)', borderRadius: 10, paddingHorizontal: 8, paddingVertical: 2 },
  countChipText: { fontSize: 11, fontWeight: '700', color: Colors.primaryDark },
  // Day grouping header
  dayGroup: { marginTop: 18 },
  dayHeader: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 12 },
  dayHeaderText: { fontSize: 12, fontWeight: '800', color: Colors.textMuted, letterSpacing: 0.6, textTransform: 'uppercase' },
  dayHeaderLine: { flex: 1, height: 1, backgroundColor: Colors.border },
  dayHeaderCount: { fontSize: 11, fontWeight: '600', color: Colors.textLight },

  // Warm "paper" entry card
  paperCard: {
    flexDirection: 'row',
    gap: 14,
    backgroundColor: '#FFFDF8',
    borderRadius: 18,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#F1E8E2',
    shadowColor: '#6b5b4a',
    shadowOpacity: 0.1,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  moodAvatar: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  paperTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  moodLabelRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  moodDot: { width: 7, height: 7, borderRadius: 4 },
  moodName: { fontSize: 13, fontWeight: '800', letterSpacing: 0.2 },
  paperTime: { fontSize: 11, color: Colors.textLight, fontWeight: '600' },
  paperNote: { fontFamily: SERIF, fontSize: 15.5, color: '#2c2620', lineHeight: 24 },
  emptyCard: {
    backgroundColor: '#FFFDF8',
    borderRadius: 20,
    padding: 32,
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderColor: '#F1E8E2',
    marginTop: 8,
  },
  emptyIcon: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: 'rgba(122,184,154,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  emptyTitle: { fontSize: 16, fontWeight: '700', color: Colors.text },
  emptyText: { fontSize: 13, color: Colors.textMuted, textAlign: 'center', lineHeight: 20 },
});
