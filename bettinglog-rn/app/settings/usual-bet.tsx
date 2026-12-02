import React, { useEffect, useState } from 'react';
import { Text, TouchableOpacity, StyleSheet, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Colors } from '@/constants/colors';
import BackHeader from '@/components/ui/BackHeader';
import BaseBetForm from '@/components/ui/BaseBetForm';
import { getBaseBet, setBaseBet, type BaseBet } from '@/services/baseBet';

// Settings → Protection → Usual bet: change the base gambling amount.
export default function UsualBetSettings() {
  const router = useRouter();
  const [draft, setDraft] = useState<Partial<BaseBet>>({});
  useEffect(() => {
    getBaseBet().then((b) => b && setDraft(b));
  }, []);
  const done = draft.amount != null && draft.times != null;

  const save = async () => {
    await setBaseBet(draft as BaseBet).catch(() => {});
    router.back();
  };

  return (
    <SafeAreaView style={styles.root}>
      <BackHeader title="Usual bet" />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <Text style={styles.subtitle}>When a gambling app or site opens, your nudge uses this amount to show what the money really means.</Text>
        <BaseBetForm value={draft} onChange={setDraft} />
        <TouchableOpacity style={[styles.save, !done && { opacity: 0.4 }]} onPress={save} disabled={!done} activeOpacity={0.85} accessibilityRole="button">
          <Text style={styles.saveText}>Save</Text>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.bg },
  scroll: { padding: 24, paddingTop: 8, paddingBottom: 40 },
  subtitle: { fontSize: 14, color: Colors.textMuted, lineHeight: 20, marginBottom: 16 },
  save: { backgroundColor: Colors.primary, borderRadius: 16, paddingVertical: 17, alignItems: 'center', marginTop: 16 },
  saveText: { color: Colors.white, fontSize: 16, fontWeight: '600' },
});
