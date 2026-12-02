import React, { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, ActivityIndicator, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Colors } from '@/constants/colors';
import { useSpending } from '@/hooks/useSpending';
import { usePrices } from '@/hooks/usePrices';
import { priceItemIcon, describeSources } from '@/constants/priceItems';
import { peso } from '@/utils/mathEngine';
import BackHeader from '@/components/ui/BackHeader';

// Set or update the monthly spending limit. The limit drives the spending
// engine and the math-engine warnings (README §12, §14).
export default function SpendingLimitScreen() {
  const router = useRouter();
  const { spendingLimit, spendingSummary, updateSpendingLimit, resetSpending } = useSpending();
  const [value, setValue] = useState(spendingLimit ? String(spendingLimit) : '');
  const [saving, setSaving] = useState(false);
  // Same local prices + place as the Home card (chosen via "Choose my town").
  const prices = usePrices();
  const things = spendingSummary ? prices.realThings(spendingSummary.current, 4) : [];

  const handleSave = async () => {
    const amount = Number(value);
    if (!amount || amount <= 0) return;
    setSaving(true);
    try {
      await updateSpendingLimit(amount);
      router.back();
    } finally {
      setSaving(false);
    }
  };

  // A limit of 0 means "no limit" everywhere (spending engine, Profile card).
  const handleReset = () =>
    Alert.alert('Reset spending limit?', 'This removes your monthly limit and starts your spent total from ₱0.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Reset',
        style: 'destructive',
        onPress: async () => {
          setSaving(true);
          try {
            await resetSpending();
            router.back();
          } finally {
            setSaving(false);
          }
        },
      },
    ]);

  return (
    <SafeAreaView style={styles.root}>
      <BackHeader title="Spending limit" />
      <View style={styles.body}>
      <Text style={styles.subtitle}>
        Set the most you want to spend in a month. We'll warn you before you get
        there - and show what that money could be instead.
      </Text>

      <View style={styles.field}>
        <Text style={styles.label}>MONTHLY LIMIT (₱)</Text>
        <TextInput
          style={styles.input}
          value={value}
          onChangeText={setValue}
          placeholder="5000"
          placeholderTextColor={Colors.textLight}
          keyboardType="numeric"
        />
      </View>

      {spendingSummary && spendingSummary.limit > 0 && (
        <View style={styles.current}>
          <Text style={styles.currentText}>
            So far this period: {peso(spendingSummary.current)} of{' '}
            {peso(spendingSummary.limit)} ({spendingSummary.percentUsed}%)
          </Text>
        </View>
      )}

      {/* The recorded spend, routed through the same "real things" converter
          the home card uses - what the money already bet could have been. */}
      {spendingSummary && spendingSummary.current > 0 && (
        <View style={styles.couldHave}>
          <Text style={styles.couldHaveTitle}>
            {peso(spendingSummary.current)} recorded so far could have been…
          </Text>
          {things.map((a) => {
            const Icon = priceItemIcon(a.icon);
            return (
              <View key={a.key} style={styles.couldHaveRow}>
                <Icon size={16} color={Colors.primaryDark} />
                <Text style={styles.couldHaveText}>
                  <Text style={styles.couldHaveCount}>{a.count}</Text> {a.unit}
                </Text>
              </View>
            );
          })}
          {things.length > 0 && (
            <Text style={styles.couldHaveSource}>
              {prices.placeLabel} · {describeSources(things.map((a) => a.p))}
            </Text>
          )}
        </View>
      )}

      <TouchableOpacity style={styles.save} onPress={handleSave} disabled={saving}>
        {saving ? <ActivityIndicator color={Colors.white} /> : <Text style={styles.saveText}>Save limit</Text>}
      </TouchableOpacity>
      {(spendingLimit > 0 || (spendingSummary?.current ?? 0) > 0) && (
        <TouchableOpacity
          style={styles.reset}
          onPress={handleReset}
          disabled={saving}
          accessibilityRole="button"
          accessibilityLabel="Reset monthly spending limit"
        >
          <Text style={styles.resetText}>Reset limit</Text>
        </TouchableOpacity>
      )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.bg },
  body: { flex: 1, padding: 24 },
  title: { fontSize: 24, fontWeight: '700', color: Colors.text, marginTop: 12, marginBottom: 8 },
  subtitle: { fontSize: 15, color: Colors.textMuted, lineHeight: 22, marginBottom: 24 },
  field: { marginBottom: 16 },
  label: { fontSize: 12, fontWeight: '700', color: Colors.textMuted, letterSpacing: 1, marginBottom: 6 },
  input: {
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: Colors.border,
    backgroundColor: Colors.bgCard,
    fontSize: 18,
    color: Colors.text,
  },
  current: { backgroundColor: Colors.warningBg, borderColor: Colors.warningBorder, borderWidth: 1, borderRadius: 12, padding: 14, marginBottom: 20 },
  currentText: { fontSize: 14, color: '#78350f' },
  couldHave: { backgroundColor: Colors.bgCard, borderRadius: 12, padding: 14, marginBottom: 20 },
  couldHaveTitle: { fontSize: 12, fontWeight: '700', color: Colors.primaryDark, letterSpacing: 0.3, marginBottom: 8 },
  couldHaveRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 3 },
  couldHaveText: { fontSize: 14, color: Colors.text },
  couldHaveSource: { fontSize: 11, color: Colors.textLight, marginTop: 6 },
  couldHaveCount: { fontWeight: '800', color: Colors.primaryDark },
  save: { backgroundColor: Colors.primary, borderRadius: 16, paddingVertical: 17, alignItems: 'center' },
  saveText: { color: Colors.white, fontSize: 16, fontWeight: '600' },
  reset: { marginTop: 12, borderRadius: 16, paddingVertical: 15, alignItems: 'center', borderWidth: 1.5, borderColor: Colors.border },
  resetText: { color: Colors.textMuted, fontSize: 16, fontWeight: '600' },
});
