import React from 'react';
import { View, Text, ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Colors } from '@/constants/colors';
import BackHeader from '@/components/ui/BackHeader';
import { useMilestones } from '@/hooks/useMilestones';
import { useDialog } from '@/components/ui/DialogProvider';
import MilestoneRow from '@/components/ui/MilestoneRow';
import { IconStar } from '@/components/ui/icons';
import { isEarned, MAX_FOCUS, type MilestoneGroup } from '@/utils/milestones';

const GROUPS: MilestoneGroup[] = ['Bet-free', 'Showing up', 'Self-knowledge', 'Money', 'Your plan'];

// All milestones: progress summary, the user's focus picks, then every
// milestone by group. Tapping the star focuses one (max MAX_FOCUS); focused
// milestones are what the Profile card shows.
export default function MilestonesScreen() {
  const dialog = useDialog();
  const { milestones, focus, toggle } = useMilestones();
  const earned = milestones.filter(isEarned).length;
  const focused = focus.map((id) => milestones.find((m) => m.id === id)).filter((m) => !!m);

  const onStar = (id: string) => {
    if (!toggle(id)) {
      dialog('Three at a time', `You can focus on up to ${MAX_FOCUS} milestones. Unstar one to pick this instead.`);
    }
  };

  return (
    <SafeAreaView style={styles.root}>
      <BackHeader title="Milestones" subtitle="Pick what you want to work on next" />

      <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
        {/* Summary */}
        <LinearGradient colors={[Colors.primary, Colors.secondary]} style={styles.summary} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}>
          <Text style={styles.summaryValue}>
            {earned} <Text style={styles.summaryOf}>of {milestones.length} earned</Text>
          </Text>
          <View style={styles.summaryTrack}>
            <View style={[styles.summaryFill, { width: `${(earned / milestones.length) * 100}%` }]} />
          </View>
          <Text style={styles.summaryText}>
            {focused.length
              ? `Focusing on ${focused.length} of ${MAX_FOCUS}. They show on your Profile.`
              : `Tap the star on up to ${MAX_FOCUS} milestones to make them your focus.`}
          </Text>
        </LinearGradient>

        {/* Your focus */}
        <Text style={styles.sectionTitle}>Your focus</Text>
        <View style={styles.card}>
          {focused.length ? (
            focused.map((m, i) => (
              <View key={m!.id} style={i > 0 && styles.rowBorder}>
                <MilestoneRow m={m!} showWhy focused onToggleFocus={() => onStar(m!.id)} />
              </View>
            ))
          ) : (
            <View style={styles.emptyFocus}>
              <IconStar size={22} color={Colors.textLight} />
              <Text style={styles.emptyText}>
                Nothing picked yet. Choose the milestones you want to push for - goals you pick yourself are easier to keep.
              </Text>
            </View>
          )}
        </View>

        {/* Every milestone, by group */}
        {GROUPS.map((g) => {
          const list = milestones.filter((m) => m.group === g);
          const done = list.filter(isEarned).length;
          return (
            <View key={g}>
              <View style={styles.groupHead}>
                <Text style={styles.sectionTitle}>{g}</Text>
                <Text style={styles.groupCount}>
                  {done}/{list.length}
                </Text>
              </View>
              <View style={styles.card}>
                {list.map((m, i) => (
                  <View key={m.id} style={i > 0 && styles.rowBorder}>
                    <MilestoneRow m={m} showWhy focused={focus.includes(m.id)} onToggleFocus={() => onStar(m.id)} />
                  </View>
                ))}
              </View>
            </View>
          );
        })}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.bg },
  body: { padding: 20, paddingBottom: 40, gap: 12 },

  summary: { borderRadius: 22, padding: 20 },
  summaryValue: { fontSize: 30, fontWeight: '800', color: Colors.white },
  summaryOf: { fontSize: 16, fontWeight: '600', color: 'rgba(255,255,255,0.9)' },
  summaryTrack: { height: 8, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.3)', marginTop: 12, overflow: 'hidden' },
  summaryFill: { height: '100%', borderRadius: 4, backgroundColor: Colors.white },
  summaryText: { fontSize: 13, color: 'rgba(255,255,255,0.95)', marginTop: 10, lineHeight: 18 },

  sectionTitle: { fontSize: 15, fontWeight: '700', color: Colors.text, marginTop: 6 },
  groupHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: 8 },
  groupCount: { fontSize: 12, fontWeight: '700', color: Colors.textMuted },
  card: { backgroundColor: Colors.bgCard, borderRadius: 22, paddingHorizontal: 16, paddingVertical: 4 },
  rowBorder: { borderTopWidth: 1, borderTopColor: Colors.border },
  emptyFocus: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 16 },
  emptyText: { flex: 1, fontSize: 13, color: Colors.textMuted, lineHeight: 19 },
});
