import React, { useRef } from 'react';
import { View, Text, TextInput, Pressable, StyleSheet } from 'react-native';
import { Colors } from '@/constants/colors';
import { IconPlus } from '@/components/ui/icons';

const MAX_BOXES = 10;
const PLACEHOLDER = 'Type app';

// Shown when "Others" is picked, inside the same chip row: one chip-shaped text
// box per app/site the user types, then a round "+" chip that adds another box.
// Each box starts small and grows with its text (an invisible copy of the text
// sizes the chip; the input fills it). Empty boxes are ignored when saving.
// Used by onboarding and Settings → Apps You Use.
export default function OtherAppsInput({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  const boxes = value.length ? value : [''];
  const refs = useRef<(TextInput | null)[]>([]);

  const add = () => {
    if (boxes.length >= MAX_BOXES) return;
    onChange([...boxes, '']);
    setTimeout(() => refs.current[boxes.length]?.focus(), 50);
  };

  return (
    <>
      {boxes.map((v, i) => (
        <View key={i} style={[styles.chip, v.trim() !== '' && styles.chipFilled]}>
          <Text style={[styles.text, styles.sizer]} numberOfLines={1}>
            {v || PLACEHOLDER}
          </Text>
          <TextInput
            ref={(r) => {
              refs.current[i] = r;
            }}
            style={[styles.text, styles.input, v.trim() !== '' && styles.textFilled]}
            value={v}
            onChangeText={(t) => onChange(boxes.map((b, j) => (j === i ? t : b)))}
            placeholder={PLACEHOLDER}
            placeholderTextColor={Colors.textLight}
            maxLength={40}
            autoCorrect={false}
            returnKeyType="done"
            accessibilityLabel={`Other app or site ${i + 1}`}
          />
        </View>
      ))}
      {boxes.length < MAX_BOXES && (
        <Pressable
          onPress={add}
          style={({ pressed }) => [styles.plus, pressed && { backgroundColor: '#eef4fb' }]}
          accessibilityRole="button"
          accessibilityLabel="Add another app or site"
        >
          <IconPlus size={18} color={Colors.primaryDark} />
        </Pressable>
      )}
    </>
  );
}

// The typed names, trimmed, without blanks or repeats.
export const cleanOtherApps = (v: string[]) => [...new Set(v.map((s) => s.trim()).filter(Boolean))];

// Matches the app chips (border, radius, padding, font) so the boxes read as chips.
const styles = StyleSheet.create({
  chip: {
    maxWidth: '100%',
    backgroundColor: Colors.bgCard,
    borderWidth: 1.5,
    borderColor: Colors.border,
    borderStyle: 'dashed',
    borderRadius: 22,
    paddingHorizontal: 16,
    paddingVertical: 11,
    justifyContent: 'center',
  },
  chipFilled: { borderStyle: 'solid', borderColor: Colors.primary, backgroundColor: Colors.primaryLight },
  text: { fontSize: 14, color: Colors.text, minWidth: 60 },
  textFilled: { color: Colors.primaryDark, fontWeight: '600' },
  sizer: { opacity: 0, fontWeight: '600', paddingRight: 4 }, // bold + a little room so the caret never clips
  input: { ...StyleSheet.absoluteFillObject, paddingHorizontal: 16, paddingVertical: 0 },
  plus: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1.5,
    borderColor: Colors.primary,
    borderStyle: 'dashed',
    backgroundColor: Colors.bgCard,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
