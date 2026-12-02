import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import { Colors } from '@/constants/colors';
import { MOOD_COLOR } from '@/constants/moods';
import { IconFaceGreat, IconFaceGood, IconFaceOkay, IconFaceStruggling, IconFaceTempted } from '@/components/ui/icons';

// Mood options tuned for gambling recovery - "Tempted" matters here. One list
// for the Home check-in and the diary composer so both pick moods identically.
export const MOODS = [
  { Icon: IconFaceGreat, label: 'Great' },
  { Icon: IconFaceGood, label: 'Good' },
  { Icon: IconFaceOkay, label: 'Okay' },
  { Icon: IconFaceStruggling, label: 'Struggling' },
  { Icon: IconFaceTempted, label: 'Tempted' },
].map((m) => ({ ...m, color: MOOD_COLOR[m.label] }));

// Row of mood chips. The picked chip gets a soft tint of its own mood colour.
export default function MoodPicker({
  value,
  onChange,
  style,
}: {
  value: number | null;
  onChange: (index: number) => void;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={[styles.row, style]}>
      {MOODS.map((m, i) => {
        const on = value === i;
        return (
          <TouchableOpacity
            key={m.label}
            onPress={() => onChange(i)}
            style={[styles.btn, on && { borderColor: m.color + '73', backgroundColor: m.color + '1F' }]}
            activeOpacity={0.7}
            accessibilityRole="radio"
            accessibilityState={{ selected: on }}
            accessibilityLabel={`Mood: ${m.label}`}
          >
            <m.Icon size={22} color={on ? m.color : Colors.textLight} />
            <Text style={[styles.label, on && { color: m.color, fontWeight: '700' }]}>{m.label}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 8 },
  btn: { flex: 1, paddingVertical: 10, borderRadius: 12, borderWidth: 2, borderColor: 'transparent', backgroundColor: Colors.bg, alignItems: 'center', gap: 4 },
  label: { fontSize: 9, color: Colors.textMuted, fontWeight: '500' },
});
