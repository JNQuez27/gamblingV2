import React from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { Colors } from '@/constants/colors';
import { peso } from '@/utils/mathEngine';
import { BET_AMOUNTS, BET_TIMES, baseAmount, type BaseBet } from '@/services/baseBet';

type Draft = Partial<BaseBet>;

// The two "usual bet" questions + the resulting base amount. Used by the
// onboarding step and Settings → Usual bet.
export default function BaseBetForm({ value, onChange }: { value: Draft; onChange: (v: Draft) => void }) {
  const done = value.amount != null && value.times != null;
  return (
    <View>
      <Question
        n={1}
        q="When you open a gambling app or site, roughly how much do you cash in or bet each time?"
        options={BET_AMOUNTS}
        selected={value.amount}
        onPick={(amount) => onChange({ ...value, amount })}
      />
      <Question
        n={2}
        q="In one sitting, how many times do you usually cash in or bet again?"
        options={BET_TIMES}
        selected={value.times}
        onPick={(times) => onChange({ ...value, times })}
      />
      <View style={[styles.result, done && styles.resultOn]} accessibilityLiveRegion="polite">
        <Text style={styles.resultLabel}>YOUR BASE GAMBLING AMOUNT</Text>
        <Text style={[styles.resultValue, !done && { color: Colors.textLight }]}>
          {done ? `About ${peso(baseAmount(value as BaseBet))} per sitting` : 'Answer both to see it'}
        </Text>
        <Text style={styles.resultNote}>A rough guess is fine. Your nudges use this number, and it stays on this phone.</Text>
      </View>
    </View>
  );
}

function Question({
  n,
  q,
  options,
  selected,
  onPick,
}: {
  n: number;
  q: string;
  options: { label: string; value: number }[];
  selected?: number;
  onPick: (v: number) => void;
}) {
  return (
    <View style={styles.question}>
      <Text style={styles.qNum}>QUESTION {n}</Text>
      <Text style={styles.qText}>{q}</Text>
      <View style={styles.chips}>
        {options.map((o) => {
          const on = selected === o.value;
          return (
            <Pressable
              key={o.label}
              onPress={() => onPick(o.value)}
              style={({ pressed }) => [styles.chip, on && styles.chipOn, pressed && !on && { backgroundColor: '#eef4fb' }]}
              accessibilityRole="radio"
              accessibilityState={{ selected: on }}
              accessibilityLabel={o.label}
            >
              <Text style={[styles.chipText, on && styles.chipTextOn]}>{o.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  question: { backgroundColor: Colors.bgCard, borderRadius: 16, borderWidth: 1, borderColor: Colors.border, padding: 16, marginBottom: 12 },
  qNum: { fontSize: 11, fontWeight: '700', color: Colors.primaryDark, letterSpacing: 1.2 },
  qText: { fontSize: 15, fontWeight: '600', color: Colors.text, lineHeight: 21, marginTop: 4, marginBottom: 12 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 14, borderRadius: 22, borderWidth: 1.5, borderColor: Colors.border, backgroundColor: Colors.bgCard },
  chipOn: { backgroundColor: Colors.primaryLight, borderColor: Colors.primary },
  chipText: { fontSize: 14, color: Colors.text },
  chipTextOn: { color: Colors.primaryDark, fontWeight: '700' },
  result: { borderRadius: 16, padding: 16, backgroundColor: '#f4f7fa', marginTop: 4 },
  resultOn: { backgroundColor: '#e8f6ef' },
  resultLabel: { fontSize: 11, fontWeight: '700', color: Colors.textMuted, letterSpacing: 1.2 },
  resultValue: { fontSize: 20, fontWeight: '800', color: Colors.text, marginTop: 4 },
  resultNote: { fontSize: 12, color: Colors.textMuted, marginTop: 6, lineHeight: 17 },
});
