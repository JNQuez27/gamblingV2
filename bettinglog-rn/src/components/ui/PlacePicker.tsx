import React from 'react';
import { View, Text, Pressable, StyleSheet, Modal, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Colors } from '@/constants/colors';
import { IconX, IconCheck } from '@/components/ui/icons';
import type { PriceArea } from '@/utils/priceArea';

// The user picks the town whose market prices they want - typed choice, no
// location permission (the study's consent forms promise no location data).
// Places are shown as a tree from price_areas.parent_area:
// Philippines → Davao Region → province → town.
export default function PlacePicker({
  visible,
  areas,
  current,
  onPick,
  onClose,
}: {
  visible: boolean;
  areas: PriceArea[];
  current: string;
  onPick: (area: string) => void;
  onClose: () => void;
}) {
  // Under the region, its own city (Davao City) comes before the provinces.
  const LEVEL_ORDER = { country: 0, region: 1, city: 2, province: 3 };
  const children = (parent: string | null) =>
    areas
      .filter((a) => a.parent_area === parent)
      .sort((a, b) => LEVEL_ORDER[a.level] - LEVEL_ORDER[b.level] || a.name.localeCompare(b.name));
  const rows: { a: PriceArea; depth: number }[] = [];
  const walk = (parent: string | null, depth: number) =>
    children(parent).forEach((a) => {
      rows.push({ a, depth });
      walk(a.area, depth + 1);
    });
  walk(null, 0);

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <SafeAreaView edges={['bottom']} style={styles.sheet}>
          <View style={styles.head}>
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>Choose your town</Text>
              <Text style={styles.sub}>Prices come from the nearest market we track. Pick the closest place, or a province if your town isn't listed.</Text>
            </View>
            <Pressable onPress={onClose} hitSlop={12} style={styles.close} accessibilityRole="button" accessibilityLabel="Close">
              <IconX size={18} color={Colors.text} />
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={{ paddingBottom: 16 }}>
            {rows.map(({ a, depth }) => {
              const on = a.area === current;
              return (
                <Pressable
                  key={a.area}
                  onPress={() => onPick(a.area)}
                  style={({ pressed }) => [styles.row, { paddingLeft: 20 + depth * 18 }, on && styles.rowOn, pressed && !on && styles.rowPressed]}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: on }}
                  accessibilityLabel={a.name}
                >
                  <Text style={[styles.name, a.level !== 'city' && styles.nameGroup, on && { color: Colors.primaryDark }]}>{a.name}</Text>
                  {on && <IconCheck size={18} color={Colors.primaryDark} strokeWidth={2.5} />}
                </Pressable>
              );
            })}
          </ScrollView>
        </SafeAreaView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(15,23,42,0.35)', justifyContent: 'flex-end' },
  sheet: { maxHeight: '80%', backgroundColor: Colors.bg, borderTopLeftRadius: 24, borderTopRightRadius: 24, overflow: 'hidden' },
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, padding: 20, paddingBottom: 12 },
  title: { fontSize: 18, fontWeight: '700', color: Colors.text },
  sub: { fontSize: 13, color: Colors.textMuted, lineHeight: 19, marginTop: 4 },
  close: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: Colors.bgCard },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 48, paddingRight: 20, borderBottomWidth: 1, borderBottomColor: Colors.border },
  rowOn: { backgroundColor: '#eef4fb' },
  rowPressed: { backgroundColor: '#f4f7fa' },
  name: { flex: 1, fontSize: 15, color: Colors.text },
  nameGroup: { fontWeight: '700' },
});
