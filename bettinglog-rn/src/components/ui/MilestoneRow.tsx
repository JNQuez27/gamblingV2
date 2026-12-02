import React from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { Colors } from '@/constants/colors';
import { isEarned, progressOf, type Milestone } from '@/utils/milestones';
import {
  IconAward,
  IconBookOpen,
  IconCheck,
  IconClipboard,
  IconFlame,
  IconHeart,
  IconStar,
  IconTarget,
  IconTrophy,
  IconWallet,
} from '@/components/ui/icons';

const ICONS = {
  flame: IconFlame,
  award: IconAward,
  trophy: IconTrophy,
  book: IconBookOpen,
  check: IconCheck,
  heart: IconHeart,
  target: IconTarget,
  wallet: IconWallet,
  clipboard: IconClipboard,
};

const GOLD = '#d99a3a';

// One milestone: icon, title, (optional) why-it-matters line, progress bar
// with "4 / 7 days", and either an Earned tick or the percent. When
// `onToggleFocus` is given, a star button lets the user focus on it.
export default function MilestoneRow({
  m,
  showWhy = false,
  focused = false,
  onToggleFocus,
}: {
  m: Milestone;
  showWhy?: boolean;
  focused?: boolean;
  onToggleFocus?: () => void;
}) {
  const earned = isEarned(m);
  const pct = progressOf(m);
  const Icon = ICONS[m.icon];
  return (
    <View
      style={styles.row}
      accessible={!onToggleFocus}
      accessibilityLabel={`${m.title}. ${earned ? 'Earned' : `${Math.min(m.current, m.target)} of ${m.target} ${m.unit}`}`}
    >
      <View style={[styles.icon, earned ? styles.iconEarned : focused ? styles.iconFocus : styles.iconTodo]}>
        <Icon size={18} color={earned ? Colors.secondaryDark : focused ? GOLD : Colors.textMuted} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.title}>{m.title}</Text>
        {showWhy && <Text style={styles.why}>{m.why}</Text>}
        <View style={styles.track}>
          <View style={[styles.fill, { width: `${pct * 100}%`, backgroundColor: earned ? Colors.secondary : focused ? GOLD : Colors.primary }]} />
        </View>
        <Text style={styles.count}>
          {earned ? 'Earned' : `${Math.min(m.current, m.target)} / ${m.target} ${m.unit}`}
        </Text>
      </View>
      {onToggleFocus ? (
        <Pressable
          onPress={onToggleFocus}
          disabled={earned}
          hitSlop={6}
          style={({ pressed }) => [styles.star, pressed && styles.starPressed, earned && { opacity: 0 }]}
          accessibilityRole="button"
          accessibilityState={{ selected: focused, disabled: earned }}
          accessibilityLabel={focused ? `Stop focusing on ${m.title}` : `Focus on ${m.title}`}
        >
          <IconStar size={20} color={focused ? GOLD : Colors.textLight} fill={focused ? GOLD : 'none'} />
        </Pressable>
      ) : earned ? (
        <View style={styles.done}>
          <IconCheck size={12} color={Colors.white} strokeWidth={3} />
        </View>
      ) : (
        <Text style={styles.pct}>{Math.round(pct * 100)}%</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 14, paddingVertical: 12, alignItems: 'center' },
  icon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  iconEarned: { backgroundColor: 'rgba(122,184,154,0.18)' },
  iconFocus: { backgroundColor: 'rgba(217,154,58,0.14)' },
  iconTodo: { backgroundColor: Colors.bg },
  title: { fontSize: 14, fontWeight: '700', color: Colors.text },
  why: { fontSize: 12, color: Colors.textMuted, marginTop: 2, lineHeight: 17 },
  track: { height: 5, borderRadius: 3, backgroundColor: Colors.bg, marginTop: 8, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 3 },
  count: { fontSize: 11, color: Colors.textMuted, marginTop: 4, fontWeight: '600' },
  pct: { fontSize: 12, fontWeight: '700', color: Colors.textMuted, minWidth: 34, textAlign: 'right' },
  done: { width: 24, height: 24, borderRadius: 12, backgroundColor: Colors.secondary, alignItems: 'center', justifyContent: 'center' },
  star: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  starPressed: { backgroundColor: 'rgba(217,154,58,0.14)' },
});
