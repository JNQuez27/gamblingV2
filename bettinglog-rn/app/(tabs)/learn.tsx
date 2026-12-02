import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, ScrollView, Pressable, TextInput, StyleSheet, Linking, Share } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { Colors } from '@/constants/colors';
import { MENTAL_HEALTH_TERMS } from '@/constants/mentalHealthTerms';
import type { GamblingCategory } from '@/constants/gamblingApps';
import { getChosenApps, categoriesFor } from '@/services/gamblingProfile';
import GuidedPractice from '@/components/learn/GuidedPractice';
import {
  PRACTICES,
  DAILY_TIPS,
  TYPE_TIPS,
  TYPE_LABEL,
  TIP_ACTION_LABEL,
  RESOURCES,
  RESOURCE_GROUPS,
  PH_HELP,
  type Practice,
  type PracticeMode,
  type Resource,
  type ResourceGroup,
  type Tip,
} from '@/constants/learnContent';
import {
  IconBulb,
  IconTarget,
  IconUsers,
  IconWind,
  IconWaves,
  IconLeaf,
  IconExternalLink,
  IconPlus,
  IconMinus,
  IconSearch,
  IconX,
  IconChevronRight,
} from '@/components/ui/icons';

type IconT = React.ComponentType<{ size?: number; color?: string }>;

const PRACTICE_META: Record<PracticeMode, { Icon: IconT; accent: string }> = {
  breathe: { Icon: IconWind, accent: Colors.primaryDark },
  surf: { Icon: IconWaves, accent: '#c78a2a' },
  ground: { Icon: IconLeaf, accent: Colors.secondaryDark },
};
const GROUP_META: Record<ResourceGroup, { Icon: IconT; accent: string; tint: string }> = {
  'Get support': { Icon: IconUsers, accent: Colors.secondaryDark, tint: '#e9f5ef' },
  'Self-help tools': { Icon: IconTarget, accent: Colors.primaryDark, tint: '#eef4fb' },
  Understand: { Icon: IconBulb, accent: '#c78a2a', tint: '#fdf3e0' },
};

// Opens inside the app (Custom Tab) so the user isn't thrown out to Chrome.
const openLink = (url: string) => WebBrowser.openBrowserAsync(url).catch(() => Linking.openURL(url).catch(() => {}));

// Learn, organised by what the user needs:
//   1. When the urge hits - guided practices (GuidedPractice)
//   2. Today's tip - one idea + one action in the app
//   3. Help & reading - PH help first; the chips sit right above the list they filter
//   4. Words to know - glossary
// Search (header icon) replaces the sections with one results list.
export default function LearnScreen() {
  const router = useRouter();
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState('');
  const [group, setGroup] = useState<ResourceGroup>('Get support');
  const [openTerm, setOpenTerm] = useState<string | null>(null);
  const [guided, setGuided] = useState<Practice | null>(null);

  // The gambling types the user reported (Settings → Apps You Use).
  const [focusCats, setFocusCats] = useState<GamblingCategory[]>([]);
  useEffect(() => {
    getChosenApps()
      .then((apps) => setFocusCats(categoriesFor(apps).filter((c) => c !== 'other')))
      .catch(() => {});
  }, []);

  // Today's tip: changes at midnight; every other day it's about the user's type.
  // Local day number (PH midnight, not UTC midnight = 8 AM in PH).
  const dayIndex = Math.floor((Date.now() - new Date().getTimezoneOffset() * 60_000) / 86_400_000);
  const today = useMemo((): { tip: Tip; forType: GamblingCategory | null } => {
    const cat = focusCats.length ? focusCats[dayIndex % focusCats.length] : null;
    if (cat && TYPE_TIPS[cat] && dayIndex % 2 === 0) return { tip: TYPE_TIPS[cat]!, forType: cat };
    return { tip: DAILY_TIPS[dayIndex % DAILY_TIPS.length], forType: null };
  }, [focusCats, dayIndex]);

  const forYou = (r: Resource) => r.topics?.find((t) => focusCats.includes(t)) ?? null;
  const resources = useMemo(
    () =>
      RESOURCES.filter((r) => r.group === group).sort(
        (a, b) => Number(!!b.ph) - Number(!!a.ph) || Number(!!forYou(b)) - Number(!!forYou(a)),
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [group, focusCats],
  );

  const runAction = (t: Tip) => {
    switch (t.action) {
      case 'diary':
        return router.navigate('/(tabs)/diary');
      case 'spending':
        return router.push('/settings/spending-limit');
      case 'share':
        return Share.share({ message: "I'm working on cutting down my gambling. Can I check in with you when it gets hard?" }).catch(() => {});
      case 'helpline':
        return Linking.openURL(`tel:${PH_HELP.npghTel}`).catch(() => {});
      case 'exclusion':
        return openLink('https://osea.pagcor.ph/');
      case 'practice':
        return setGuided(PRACTICES.find((p) => p.mode === 'surf')!);
    }
  };

  // One search over everything on the page.
  const q = query.trim().toLowerCase();
  const results = useMemo(() => {
    if (!q) return [];
    const has = (...s: string[]) => s.join(' ').toLowerCase().includes(q);
    return [
      ...PRACTICES.filter((p) => has(p.label, p.useWhen, ...p.steps)).map((p) => ({ kind: 'Practice', title: p.label, sub: `Use when: ${p.useWhen}`, go: () => setGuided(p) })),
      ...[...DAILY_TIPS, ...Object.values(TYPE_TIPS)].filter((t) => has(t!.text, t!.why)).map((t) => ({ kind: 'Tip', title: t!.text, sub: TIP_ACTION_LABEL[t!.action], go: () => runAction(t!) })),
      ...RESOURCES.filter((r) => has(r.source, r.title, r.desc)).map((r) => ({ kind: r.group, title: r.title, sub: r.source, go: () => openLink(r.url) })),
      ...MENTAL_HEALTH_TERMS.filter((t) => has(t.term, t.short, t.detail)).map((t) => ({ kind: 'Term', title: t.term, sub: t.short, go: () => { setSearching(false); setQuery(''); setOpenTerm(t.term); } })),
    ];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  const closeSearch = () => {
    setSearching(false);
    setQuery('');
  };

  return (
    <SafeAreaView style={styles.root}>
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        <LinearGradient colors={Colors.headerGradient} style={styles.header} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}>
          {searching ? (
            <View style={styles.searchBar}>
              <IconSearch size={16} color={Colors.textLight} />
              <TextInput
                style={styles.searchInput}
                value={query}
                onChangeText={setQuery}
                autoFocus
                placeholder="Search practices, tips, help, terms…"
                placeholderTextColor={Colors.textLight}
                accessibilityLabel="Search Learn"
              />
              <Pressable onPress={closeSearch} hitSlop={10} accessibilityRole="button" accessibilityLabel="Close search">
                <IconX size={18} color={Colors.textMuted} />
              </Pressable>
            </View>
          ) : (
            <View style={styles.headRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.title}>Learn</Text>
                <Text style={styles.subtitle}>Tools for the urge, and help to understand it.</Text>
              </View>
              <Pressable onPress={() => setSearching(true)} style={({ pressed }) => [styles.iconBtn, pressed && { opacity: 0.7 }]} accessibilityRole="button" accessibilityLabel="Search Learn">
                <IconSearch size={20} color={Colors.text} />
              </Pressable>
            </View>
          )}
        </LinearGradient>

        {searching ? (
          <View style={styles.body}>
            {!q ? (
              <Text style={styles.caption}>Type to search everything on this page.</Text>
            ) : results.length === 0 ? (
              <View style={styles.empty}>
                <Text style={styles.emptyText}>Nothing found for "{query}".</Text>
              </View>
            ) : (
              results.map((r, i) => (
                <Pressable key={`${r.kind}-${i}`} onPress={r.go} style={({ pressed }) => [styles.resultRow, pressed && styles.pressed]} accessibilityRole="button">
                  <View style={{ flex: 1 }}>
                    <Text style={styles.resultKind}>{r.kind.toUpperCase()}</Text>
                    <Text style={styles.resultTitle}>{r.title}</Text>
                    <Text style={styles.resultSub} numberOfLines={2}>{r.sub}</Text>
                  </View>
                  <IconChevronRight size={16} color={Colors.textLight} />
                </Pressable>
              ))
            )}
          </View>
        ) : (
          <View style={styles.body}>
            {/* 1. When the urge hits */}
            <Text style={styles.sectionTitle}>When the urge hits</Text>
            <Text style={styles.caption}>Pick one and follow along. Each takes 3 to 10 minutes.</Text>
            {PRACTICES.map((p) => {
              const m = PRACTICE_META[p.mode];
              return (
                <Pressable
                  key={p.mode}
                  onPress={() => setGuided(p)}
                  style={({ pressed }) => [styles.card, styles.practiceCard, pressed && styles.pressed]}
                  accessibilityRole="button"
                  accessibilityLabel={`${p.label}, ${p.minutes} minutes. Use when ${p.useWhen} Opens a guided session.`}
                >
                  <View style={[styles.iconTile, { backgroundColor: m.accent + '14' }]}>
                    <m.Icon size={20} color={m.accent} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <View style={styles.practiceHead}>
                      <Text style={styles.cardTitle}>{p.label}</Text>
                      <Text style={styles.minutes}>{p.minutes} min</Text>
                    </View>
                    <Text style={styles.useWhen}>
                      <Text style={styles.useWhenLabel}>Use when: </Text>
                      {p.useWhen}
                    </Text>
                  </View>
                  <IconChevronRight size={16} color={Colors.textLight} />
                </Pressable>
              );
            })}

            {/* 2. Today's tip */}
            <View style={styles.tipCard}>
              <Text style={styles.tipLabel}>{today.forType ? `TODAY'S TIP · FOR YOUR ${TYPE_LABEL[today.forType].toUpperCase()}` : "TODAY'S TIP"}</Text>
              <Text style={styles.tipText}>{today.tip.text}</Text>
              <Text style={styles.tipWhy}>Why it helps: {today.tip.why}</Text>
              <Pressable onPress={() => runAction(today.tip)} style={({ pressed }) => [styles.tipBtn, pressed && { opacity: 0.8 }]} accessibilityRole="button">
                <Text style={styles.tipBtnText}>{TIP_ACTION_LABEL[today.tip.action]}</Text>
                <IconChevronRight size={14} color="#8a5a12" />
              </Pressable>
            </View>

            {/* 3. Help & reading - chips filter the list right below them */}
            <Text style={styles.sectionTitle}>Help & reading</Text>
            <Text style={styles.caption}>Free, trusted services. Philippine help is listed first.</Text>
            <View style={styles.chips} accessibilityRole="tablist">
              {RESOURCE_GROUPS.map((g) => {
                const on = g === group;
                return (
                  <Pressable
                    key={g}
                    onPress={() => setGroup(g)}
                    style={[styles.chip, on && styles.chipOn]}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: on }}
                  >
                    <Text style={[styles.chipText, on && styles.chipTextOn]}>{g}</Text>
                  </Pressable>
                );
              })}
            </View>
            {resources.map((r) => {
              const m = GROUP_META[r.group];
              const fy = forYou(r);
              return (
                <Pressable
                  key={r.url}
                  onPress={() => openLink(r.url)}
                  style={({ pressed }) => [styles.card, styles.resourceCard, pressed && styles.pressed]}
                  accessibilityRole="link"
                  accessibilityLabel={`${r.title}, ${r.source}. Opens in the app.`}
                >
                  <View style={[styles.iconTile, { backgroundColor: m.tint }]}>
                    <m.Icon size={18} color={m.accent} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <View style={styles.badges}>
                      <Text style={[styles.source, { color: m.accent }]}>{r.source}</Text>
                      {r.ph && <Text style={[styles.badge, styles.badgePh]}>Philippines</Text>}
                      {fy && <Text style={[styles.badge, styles.badgeYou]}>For you · {TYPE_LABEL[fy]}</Text>}
                    </View>
                    <Text style={styles.cardTitle}>{r.title}</Text>
                    <Text style={styles.cardDesc}>{r.desc}</Text>
                  </View>
                  <IconExternalLink size={15} color={Colors.textLight} />
                </Pressable>
              );
            })}

            {/* 4. Words to know */}
            <Text style={styles.sectionTitle}>Words to know</Text>
            <Text style={styles.caption}>Putting a name to what you feel makes it easier to handle. Tap a word.</Text>
            <View style={styles.card}>
              {MENTAL_HEALTH_TERMS.map((t, i) => {
                const open = openTerm === t.term;
                return (
                  <View key={t.term}>
                    {i > 0 && <View style={styles.divider} />}
                    <Pressable
                      onPress={() => setOpenTerm(open ? null : t.term)}
                      style={styles.termRow}
                      accessibilityRole="button"
                      accessibilityState={{ expanded: open }}
                      accessibilityLabel={`${t.term}: ${t.short}`}
                    >
                      <View style={{ flex: 1 }}>
                        <Text style={styles.termTitle}>{t.term}</Text>
                        <Text style={styles.cardDesc}>{t.short}</Text>
                        {open && <Text style={styles.termDetail}>{t.detail}</Text>}
                      </View>
                      {open ? <IconMinus size={14} color={Colors.textMuted} /> : <IconPlus size={14} color={Colors.textMuted} />}
                    </Pressable>
                  </View>
                );
              })}
            </View>
          </View>
        )}
      </ScrollView>

      <GuidedPractice
        practice={guided}
        onClose={() => setGuided(null)}
        onTryAnother={() => setGuided((g) => PRACTICES.find((p) => p.mode !== g?.mode && p.mode !== 'surf') ?? PRACTICES[0])}
      />
    </SafeAreaView>
  );
}

const shadow = {
  shadowColor: '#22303e',
  shadowOpacity: 0.05,
  shadowRadius: 10,
  shadowOffset: { width: 0, height: 3 },
  elevation: 1,
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.bg },
  scroll: { paddingBottom: 24 },
  header: { padding: 24, paddingTop: 16, borderBottomLeftRadius: 28, borderBottomRightRadius: 28 },
  headRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  title: { fontSize: 22, fontWeight: '700', color: Colors.text },
  subtitle: { fontSize: 13, color: Colors.textMuted, marginTop: 4 },
  iconBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(255,255,255,0.85)', alignItems: 'center', justifyContent: 'center' },
  searchBar: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: 'rgba(255,255,255,0.9)', borderRadius: 14, paddingHorizontal: 16, minHeight: 48 },
  searchInput: { flex: 1, fontSize: 15, color: Colors.text, paddingVertical: 10 },

  body: { padding: 24, gap: 10 },
  sectionTitle: { fontSize: 16, fontWeight: '700', color: Colors.text, marginTop: 10 },
  caption: { fontSize: 12.5, color: Colors.textMuted, marginTop: -6, marginBottom: 2 },
  pressed: { backgroundColor: '#eef4fb' },
  card: { backgroundColor: Colors.bgCard, borderRadius: 18, paddingHorizontal: 16, paddingVertical: 4, ...shadow },
  iconTile: { width: 42, height: 42, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  cardTitle: { fontSize: 14.5, fontWeight: '700', color: Colors.text, lineHeight: 20 },
  cardDesc: { fontSize: 12.5, color: Colors.textMuted, lineHeight: 18, marginTop: 2 },

  practiceCard: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14 },
  practiceHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  minutes: { fontSize: 11, fontWeight: '700', color: Colors.secondaryDark, backgroundColor: Colors.bg, borderRadius: 8, paddingHorizontal: 7, paddingVertical: 2, overflow: 'hidden' },
  useWhen: { fontSize: 12.5, color: Colors.textMuted, lineHeight: 18, marginTop: 3 },
  useWhenLabel: { fontWeight: '700', color: Colors.text },

  tipCard: { backgroundColor: '#fff4e0', borderRadius: 18, padding: 16, marginTop: 8 },
  tipLabel: { fontSize: 11, fontWeight: '700', color: '#c78a2a', letterSpacing: 1 },
  tipText: { fontSize: 15, fontWeight: '700', color: Colors.text, lineHeight: 21, marginTop: 6 },
  tipWhy: { fontSize: 13, color: Colors.textMuted, lineHeight: 19, marginTop: 6 },
  tipBtn: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 4, minHeight: 40, paddingHorizontal: 14, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.8)', marginTop: 12 },
  tipBtnText: { fontSize: 13, fontWeight: '700', color: '#8a5a12' },

  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 2 },
  chip: { minHeight: 40, justifyContent: 'center', paddingHorizontal: 16, borderRadius: 20, backgroundColor: Colors.bgCard, borderWidth: 1, borderColor: Colors.border },
  chipOn: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  chipText: { fontSize: 13, fontWeight: '600', color: Colors.textMuted },
  chipTextOn: { color: Colors.white, fontWeight: '700' },
  resourceCard: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingVertical: 16 },
  badges: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6, marginBottom: 3 },
  source: { fontSize: 11, fontWeight: '800', letterSpacing: 0.4 },
  badge: { fontSize: 10.5, fontWeight: '700', borderRadius: 6, paddingHorizontal: 6, paddingVertical: 1, overflow: 'hidden' },
  badgePh: { color: '#1d4ed8', backgroundColor: '#dbeafe' },
  badgeYou: { color: '#8a5a12', backgroundColor: '#fdf3e0' },

  divider: { height: 1, backgroundColor: Colors.border },
  termRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingVertical: 13 },
  termTitle: { fontSize: 14, fontWeight: '700', color: Colors.text },
  termDetail: { fontSize: 12.5, color: Colors.textMuted, marginTop: 8, lineHeight: 19, borderLeftWidth: 3, borderLeftColor: Colors.primaryLight, paddingLeft: 10 },

  empty: { backgroundColor: Colors.bgCard, borderRadius: 16, padding: 20, alignItems: 'center' },
  emptyText: { fontSize: 13, color: Colors.textMuted, textAlign: 'center' },
  resultRow: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: Colors.bgCard, borderRadius: 16, padding: 14, ...shadow },
  resultKind: { fontSize: 10.5, fontWeight: '800', color: Colors.primaryDark, letterSpacing: 1 },
  resultTitle: { fontSize: 14, fontWeight: '700', color: Colors.text, marginTop: 2 },
  resultSub: { fontSize: 12.5, color: Colors.textMuted, marginTop: 2 },
});
