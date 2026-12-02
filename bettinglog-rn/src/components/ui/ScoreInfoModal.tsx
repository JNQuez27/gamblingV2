import React, { useEffect, useRef, useState } from 'react';
import { View, Text, Modal, Pressable, TouchableOpacity, ScrollView, StyleSheet, Animated, Easing } from 'react-native';
import { Colors } from '@/constants/colors';
import { IconX, IconFileText, type IconProps } from '@/components/ui/icons';

export type ScoreSegment = {
  label: string;   // "Low risk"
  range: string;   // "1-2"
  color: string;
  weight?: number; // bar width share (default 1)
  active: boolean; // where the user sits; the rest are faded
};

export type ScoreInfo = {
  Icon: (p: IconProps) => React.ReactElement;
  accent: string;
  eyebrow: string;             // "GAMBLING RISK SCORE"
  value: string;               // "15/27"
  asOf?: string;               // "Your current score · as of Oct 22"
  band?: { label: string; color: string };
  scale?: ScoreSegment[];
  message: string;
  // Plain list under the message (e.g. what an amount could buy).
  list?: { key: string; Icon: React.ComponentType<{ size?: number; color?: string }>; count: number; text: string }[];
  footnote?: string;
  // Past results, newest first. Lower is better for every score shown here.
  history?: { date: string; score: number; label: string; color: string }[];
  action?: { text: string; onPress: () => void };
};

// Detail popup for a progress stat: big colored score, band chip, a color
// scale showing where the score sits, and an X to close (no Close button).
export default function ScoreInfoModal({ info, onClose }: { info: ScoreInfo | null; onClose: () => void }) {
  const scale = useRef(new Animated.Value(0.92)).current;
  const opacity = useRef(new Animated.Value(0)).current;
  // History opens from the top-right button and swaps in for the scale + message.
  const [showHistory, setShowHistory] = useState(false);

  useEffect(() => {
    setShowHistory(false);
    if (!info) return;
    scale.setValue(0.92);
    opacity.setValue(0);
    Animated.parallel([
      Animated.spring(scale, { toValue: 1, useNativeDriver: true, friction: 7, tension: 90 }),
      Animated.timing(opacity, { toValue: 1, duration: 160, easing: Easing.out(Easing.quad), useNativeDriver: true }),
    ]).start();
  }, [info, scale, opacity]);

  const color = info?.band?.color ?? info?.accent ?? Colors.primary;

  return (
    <Modal transparent visible={!!info} animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={styles.scrim} onPress={onClose} accessibilityLabel="Close">
        {info && (
          // Inner Pressable swallows taps so only the scrim closes.
          <Pressable onPress={() => {}} style={{ width: '100%', maxWidth: 360 }}>
            <Animated.View style={[styles.card, { opacity, transform: [{ scale }] }]}>
              <View style={[styles.banner, { backgroundColor: color + '1f' }]} />
              <TouchableOpacity onPress={onClose} style={styles.close} hitSlop={12} accessibilityRole="button" accessibilityLabel="Close">
                <IconX size={18} color={Colors.textMuted} />
              </TouchableOpacity>
              {!!info.history?.length && (
                <TouchableOpacity
                  onPress={() => setShowHistory((v) => !v)}
                  style={[styles.historyBtn, showHistory && { backgroundColor: color }]}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityState={{ selected: showHistory }}
                  accessibilityLabel={showHistory ? 'Hide history' : 'Show history'}
                >
                  <IconFileText size={18} color={showHistory ? Colors.white : Colors.textMuted} />
                </TouchableOpacity>
              )}

              <View style={[styles.iconWrap, { borderColor: color + '55' }]}>
                <info.Icon size={24} color={color} />
              </View>
              <Text style={styles.eyebrow}>{info.eyebrow}</Text>
              <Text style={[styles.value, { color }]}>{info.value}</Text>
              {info.band && (
                <View style={[styles.chip, { backgroundColor: info.band.color + '22' }]}>
                  <Text style={[styles.chipText, { color: info.band.color }]}>{info.band.label}</Text>
                </View>
              )}
              {!!info.asOf && <Text style={styles.asOf}>{info.asOf}</Text>}

              {!showHistory && info.scale && (
                <View style={styles.scaleWrap}>
                  <View style={styles.bar}>
                    {info.scale.map((s, i) => (
                      <View
                        key={i}
                        style={{ flex: s.weight ?? 1, backgroundColor: s.color, opacity: s.active ? 1 : 0.25, height: s.active ? 12 : 8, borderRadius: 6 }}
                      />
                    ))}
                  </View>
                  <View style={styles.bar}>
                    {info.scale.map((s, i) => (
                      <View key={i} style={{ flex: s.weight ?? 1, alignItems: 'center' }}>
                        <Text style={[styles.segRange, s.active && { color: s.color }]}>{s.range}</Text>
                        <Text style={[styles.segLabel, s.active && { color: Colors.text, fontWeight: '700' }]} numberOfLines={2}>
                          {s.label}
                        </Text>
                      </View>
                    ))}
                  </View>
                </View>
              )}

              {!showHistory && <Text style={styles.message}>{info.message}</Text>}

              {!showHistory && info.list && (
                <ScrollView style={styles.list} nestedScrollEnabled showsVerticalScrollIndicator={false}>
                  {info.list.map((it) => (
                    <View key={it.key} style={styles.listRow}>
                      <it.Icon size={17} color={Colors.primaryDark} />
                      <Text style={styles.listText}>
                        <Text style={styles.listCount}>{it.count}</Text> {it.text}
                      </Text>
                    </View>
                  ))}
                </ScrollView>
              )}
              {!showHistory && !!info.footnote && <Text style={styles.footnote}>{info.footnote}</Text>}

              {showHistory && info.history && info.history.length > 0 && (
                <View style={styles.history}>
                  <View style={styles.historyHead}>
                    <Text style={styles.historyTitle}>Your history</Text>
                    {info.history.length > 1 && (() => {
                      const diff = info.history[0].score - info.history[1].score;
                      const better = diff < 0;
                      return (
                        <Text style={[styles.trend, { color: diff === 0 ? Colors.textMuted : better ? '#3f9a6b' : '#c9433f' }]}>
                          {diff === 0 ? 'Same as last time' : `${better ? '↓' : '↑'} ${Math.abs(diff)} since ${info.history[1].date}`}
                        </Text>
                      );
                    })()}
                  </View>
                  <ScrollView style={{ maxHeight: 260 }} nestedScrollEnabled showsVerticalScrollIndicator={false}>
                    {info.history.map((h, i) => (
                      <View key={i} style={[styles.historyRow, i > 0 && styles.historyRowBorder]}>
                        <View style={[styles.historyDot, { backgroundColor: h.color }]} />
                        <Text style={styles.historyDate}>{h.date}</Text>
                        {i === 0 && <Text style={styles.latestTag}>Latest</Text>}
                        <Text style={[styles.historyLabel, { color: h.color }]} numberOfLines={1}>{h.label}</Text>
                        <Text style={styles.historyScore}>{h.score}</Text>
                      </View>
                    ))}
                  </ScrollView>
                </View>
              )}

              {info.action && (
                <TouchableOpacity
                  onPress={() => {
                    onClose();
                    info.action!.onPress();
                  }}
                  activeOpacity={0.85}
                  style={[styles.btn, { backgroundColor: color }]}
                  accessibilityRole="button"
                >
                  <Text style={styles.btnText}>{info.action.text}</Text>
                </TouchableOpacity>
              )}
            </Animated.View>
          </Pressable>
        )}
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  scrim: { flex: 1, backgroundColor: 'rgba(17,24,39,0.5)', alignItems: 'center', justifyContent: 'center', padding: 28 },
  card: {
    backgroundColor: Colors.white,
    borderRadius: 26,
    paddingHorizontal: 22,
    paddingTop: 30,
    paddingBottom: 22,
    alignItems: 'center',
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 10 },
    elevation: 12,
  },
  banner: { position: 'absolute', top: 0, left: 0, right: 0, height: 96 },
  close: {
    position: 'absolute',
    top: 12,
    right: 12,
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: Colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconWrap: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: Colors.white,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 24,
  },
  eyebrow: { fontSize: 11.5, fontWeight: '700', letterSpacing: 1.4, color: Colors.textMuted, textTransform: 'uppercase' },
  value: { fontSize: 48, fontWeight: '800', marginTop: 2, letterSpacing: -1 },
  asOf: { fontSize: 12.5, color: Colors.textMuted, marginTop: 8, textAlign: 'center' },
  chip: { borderRadius: 999, paddingHorizontal: 14, paddingVertical: 5, marginTop: 2 },
  chipText: { fontSize: 13.5, fontWeight: '700' },
  scaleWrap: { width: '100%', marginTop: 20, gap: 6 },
  bar: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  segRange: { fontSize: 12, fontWeight: '700', color: Colors.textLight },
  segLabel: { fontSize: 10.5, color: Colors.textLight, textAlign: 'center', marginTop: 1 },
  message: { fontSize: 14.5, color: Colors.textMuted, textAlign: 'center', lineHeight: 21, marginTop: 18 },
  // Icon-only, on the white body just under the tinted header, right side.
  list: { alignSelf: 'stretch', maxHeight: 300, marginTop: 14 },
  listRow: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#f5f8fb', borderRadius: 12, paddingHorizontal: 14, paddingVertical: 10, marginBottom: 6 },
  listText: { fontSize: 14, color: Colors.text, flex: 1 },
  listCount: { fontSize: 15, fontWeight: '800', color: Colors.primaryDark },
  footnote: { fontSize: 11.5, color: Colors.textLight, marginTop: 8, textAlign: 'center' },
  historyBtn: {
    position: 'absolute',
    top: 108,
    right: 12,
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#eef2f6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  history: { alignSelf: 'stretch', marginTop: 18, backgroundColor: '#f5f8fb', borderRadius: 16, paddingHorizontal: 14, paddingVertical: 10 },
  historyHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 },
  historyTitle: { fontSize: 13, fontWeight: '700', color: Colors.text },
  trend: { fontSize: 12, fontWeight: '700' },
  historyRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8 },
  historyRowBorder: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: '#dbe3ec' },
  historyDot: { width: 8, height: 8, borderRadius: 4 },
  historyDate: { fontSize: 13, color: Colors.text, fontWeight: '600' },
  latestTag: { fontSize: 10, fontWeight: '700', color: Colors.primaryDark, backgroundColor: '#e3eefa', borderRadius: 6, paddingHorizontal: 6, paddingVertical: 1, overflow: 'hidden' },
  historyLabel: { flex: 1, fontSize: 12, fontWeight: '600', textAlign: 'right' },
  historyScore: { width: 28, fontSize: 15, fontWeight: '800', color: Colors.text, textAlign: 'right' },
  btn: { alignSelf: 'stretch', borderRadius: 14, paddingVertical: 14, alignItems: 'center', marginTop: 18 },
  btnText: { color: Colors.white, fontSize: 15.5, fontWeight: '700' },
});
