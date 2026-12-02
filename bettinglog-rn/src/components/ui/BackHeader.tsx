// src/components/ui/BackHeader.tsx
//
// The ONE header for every pushed screen (settings pages, Price list, Visit
// Logs, Milestones, check-ins…), so the back button always sits in the same
// place: pinned at the top (render it as the first child of the screen's
// SafeAreaView, outside any ScrollView or padded container), 24dp from the
// left, 44dp round. Optional subtitle under the title.
import React from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Path } from 'react-native-svg';
import { Colors } from '@/constants/colors';

export default function BackHeader({ title, subtitle, onBack }: { title: string; subtitle?: string; onBack?: () => void }) {
  const router = useRouter();
  return (
    <LinearGradient colors={Colors.headerGradient} style={styles.bar} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}>
      <View style={styles.row}>
        <Pressable
          onPress={onBack ?? (() => router.back())}
          style={({ pressed }) => [styles.btn, pressed && styles.btnPressed]}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Go back"
        >
          <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={Colors.text} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <Path d="M15 18l-6-6 6-6" />
          </Svg>
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={styles.title} numberOfLines={1}>
            {title}
          </Text>
          {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
        </View>
      </View>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  bar: { paddingHorizontal: 24, paddingTop: 12, paddingBottom: 18, borderBottomLeftRadius: 28, borderBottomRightRadius: 28 },
  // Top-aligned so the button sits at the same spot with or without a subtitle.
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 14 },
  btn: { width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(255,255,255,0.85)', alignItems: 'center', justifyContent: 'center' },
  btnPressed: { backgroundColor: '#ffffff', opacity: 0.7 },
  title: { fontSize: 22, lineHeight: 28, marginTop: 8, fontWeight: '700', color: Colors.text }, // centred on the 44dp button
  subtitle: { fontSize: 13, color: Colors.textMuted, marginTop: 2, lineHeight: 18 },
});
