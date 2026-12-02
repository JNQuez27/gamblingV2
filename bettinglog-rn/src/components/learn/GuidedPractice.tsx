import React, { useEffect, useRef, useState } from 'react';
import { View, Text, Pressable, StyleSheet, Modal, Animated, Easing, Linking, AccessibilityInfo } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Colors } from '@/constants/colors';
import { IconX, IconCheck } from '@/components/ui/icons';
import { useAppContext } from '@/providers/app-provider';
import { PH_HELP, type Practice } from '@/constants/learnContent';

type Outcome = { mood: 'Good' | 'Okay' | 'Tempted'; label: string; note: string };
const OUTCOMES: Outcome[] = [
  { mood: 'Good', label: 'Yes, it passed', note: 'the urge passed' },
  { mood: 'Okay', label: "It's weaker", note: 'the urge got weaker' },
  { mood: 'Tempted', label: 'Still strong', note: 'the urge was still strong' },
];

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.max(0, s) % 60).padStart(2, '0')}`;

// Full-screen guided version of a practice: a breathing circle, an urge-surfing
// timer, or a grounding checklist. Ends with "Did the urge pass?", which is
// logged to the diary (mood + note) so the user can see what works for them.
export default function GuidedPractice({
  practice,
  onClose,
  onTryAnother,
}: {
  practice: Practice | null;
  onClose: () => void;
  onTryAnother: () => void;
}) {
  return (
    <Modal visible={!!practice} animationType="slide" onRequestClose={onClose}>
      {practice && <Session key={practice.mode} practice={practice} onClose={onClose} onTryAnother={onTryAnother} />}
    </Modal>
  );
}

function Session({ practice, onClose, onTryAnother }: { practice: Practice; onClose: () => void; onTryAnother: () => void }) {
  const { addDiaryEntry } = useAppContext();
  const total = practice.minutes * 60;
  const timed = practice.mode !== 'ground';
  const [elapsed, setElapsed] = useState(0);
  const [finished, setFinished] = useState(false);
  const [outcome, setOutcome] = useState<Outcome | null>(null);

  useEffect(() => {
    if (!timed || finished) return;
    const id = setInterval(() => setElapsed((e) => e + 1), 1000);
    return () => clearInterval(id);
  }, [timed, finished]);
  useEffect(() => {
    if (timed && elapsed >= total) setFinished(true);
  }, [timed, elapsed, total]);

  const answer = (o: Outcome) => {
    setOutcome(o);
    const mins = Math.max(1, Math.round((timed ? elapsed : 0) / 60));
    const did = timed ? `${practice.label} (${mins} min)` : practice.label;
    addDiaryEntry(o.mood, `Did ${did} from Learn - ${o.note}.`).catch(() => {});
  };

  return (
    <SafeAreaView style={styles.root}>
      <View style={styles.top}>
        <Text style={styles.title}>{practice.label}</Text>
        <Pressable onPress={onClose} hitSlop={12} style={styles.close} accessibilityRole="button" accessibilityLabel="Close">
          <IconX size={20} color={Colors.text} />
        </Pressable>
      </View>

      {!finished ? (
        <View style={styles.body}>
          {practice.mode === 'breathe' && <Breathe elapsed={elapsed} steps={practice.steps} />}
          {practice.mode === 'surf' && <Surf elapsed={elapsed} total={total} steps={practice.steps} />}
          {practice.mode === 'ground' && <Ground steps={practice.steps} onDone={() => setFinished(true)} />}
          {timed && (
            <>
              <Text style={styles.timer} accessibilityLabel={`${mmss(total - elapsed)} left`}>{mmss(total - elapsed)} left</Text>
              <Pressable onPress={() => setFinished(true)} style={({ pressed }) => [styles.ghost, pressed && { opacity: 0.6 }]} accessibilityRole="button">
                <Text style={styles.ghostText}>I'm done</Text>
              </Pressable>
            </>
          )}
        </View>
      ) : !outcome ? (
        <View style={styles.body}>
          <Text style={styles.ask}>Did the urge pass?</Text>
          <Text style={styles.askSub}>Your answer goes in your diary, so you can see which practice works best for you.</Text>
          {OUTCOMES.map((o) => (
            <Pressable key={o.label} onPress={() => answer(o)} style={({ pressed }) => [styles.choice, pressed && styles.choicePressed]} accessibilityRole="button">
              <Text style={styles.choiceText}>{o.label}</Text>
            </Pressable>
          ))}
        </View>
      ) : (
        <View style={styles.body}>
          <View style={styles.doneIcon}>
            <IconCheck size={30} color={Colors.white} strokeWidth={3} />
          </View>
          {outcome.mood === 'Tempted' ? (
            <>
              <Text style={styles.ask}>That's okay. You haven't bet.</Text>
              <Text style={styles.askSub}>Strong urges sometimes need another round, or someone to talk to.</Text>
              <Pressable onPress={onTryAnother} style={({ pressed }) => [styles.primary, pressed && { opacity: 0.85 }]} accessibilityRole="button">
                <Text style={styles.primaryText}>Try another practice</Text>
              </Pressable>
              <Pressable
                onPress={() => Linking.openURL(`tel:${PH_HELP.npghTel}`).catch(() => {})}
                style={({ pressed }) => [styles.choice, pressed && styles.choicePressed]}
                accessibilityRole="button"
                accessibilityLabel={`Call the free 24/7 helpline ${PH_HELP.npghLabel}`}
              >
                <Text style={styles.choiceText}>Call the free 24/7 helpline · {PH_HELP.npghLabel}</Text>
              </Pressable>
            </>
          ) : (
            <>
              <Text style={styles.ask}>Nice work.</Text>
              <Text style={styles.askSub}>You rode it out without betting. That's saved in your diary.</Text>
              <Pressable onPress={onClose} style={({ pressed }) => [styles.primary, pressed && { opacity: 0.85 }]} accessibilityRole="button">
                <Text style={styles.primaryText}>Done</Text>
              </Pressable>
            </>
          )}
        </View>
      )}
    </SafeAreaView>
  );
}

// 4-4-4-4 box breathing: the circle grows on the in-breath, holds, shrinks.
function Breathe({ elapsed, steps }: { elapsed: number; steps: string[] }) {
  const phase = Math.floor(elapsed / 4) % 4;
  const count = 4 - (elapsed % 4);
  const scale = useRef(new Animated.Value(0.55)).current;
  const [still, setStill] = useState(false);
  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setStill).catch(() => {});
  }, []);
  useEffect(() => {
    if (still || phase % 2 === 1) return; // holds keep their size
    Animated.timing(scale, { toValue: phase === 0 ? 1 : 0.55, duration: 4000, easing: Easing.inOut(Easing.sin), useNativeDriver: true }).start();
  }, [phase, still, scale]);
  return (
    <View style={styles.center}>
      <View style={styles.circleArea}>
        <Animated.View style={[styles.circle, { transform: [{ scale }] }]} />
        <Text style={styles.count}>{count}</Text>
      </View>
      <Text style={styles.phase} accessibilityLiveRegion="polite">{steps[phase]}</Text>
    </View>
  );
}

// Urge surfing: a progress "wave" plus one prompt per quarter of the time.
function Surf({ elapsed, total, steps }: { elapsed: number; total: number; steps: string[] }) {
  const p = Math.min(1, elapsed / total);
  const step = Math.min(steps.length - 1, Math.floor(p * steps.length));
  const wave = p < 0.35 ? 'The urge is rising' : p < 0.6 ? 'Riding the peak' : 'The wave is falling';
  return (
    <View style={styles.center}>
      <Text style={styles.waveLabel}>{wave}</Text>
      <View style={styles.track}>
        <View style={[styles.fill, { width: `${p * 100}%` }]} />
      </View>
      <Text style={styles.prompt} accessibilityLiveRegion="polite">{steps[step]}</Text>
    </View>
  );
}

// 5-4-3-2-1: tap each line once you've found them.
function Ground({ steps, onDone }: { steps: string[]; onDone: () => void }) {
  const [done, setDone] = useState<number[]>([]);
  const tick = (i: number) => {
    const next = done.includes(i) ? done.filter((d) => d !== i) : [...done, i];
    setDone(next);
    if (next.length === steps.length) setTimeout(onDone, 500);
  };
  return (
    <View style={{ width: '100%' }}>
      <Text style={styles.groundHint}>Look around you. Tap each one when you've found them.</Text>
      {steps.map((s, i) => {
        const on = done.includes(i);
        return (
          <Pressable
            key={s}
            onPress={() => tick(i)}
            style={({ pressed }) => [styles.groundRow, on && styles.groundRowOn, pressed && !on && styles.choicePressed]}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: on }}
          >
            <View style={[styles.tick, on && styles.tickOn]}>{on && <IconCheck size={14} color={Colors.white} strokeWidth={3} />}</View>
            <Text style={[styles.groundText, on && { color: Colors.secondaryDark }]}>{s}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.bg },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 24, paddingTop: 12 },
  title: { fontSize: 20, fontWeight: '700', color: Colors.text },
  close: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: Colors.bgCard },
  body: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  center: { alignItems: 'center', width: '100%' },
  circleArea: { width: 240, height: 240, alignItems: 'center', justifyContent: 'center' },
  circle: { position: 'absolute', width: 240, height: 240, borderRadius: 120, backgroundColor: Colors.primaryLight },
  count: { fontSize: 44, fontWeight: '800', color: Colors.primaryDark },
  phase: { fontSize: 22, fontWeight: '700', color: Colors.text, marginTop: 24 },
  timer: { fontSize: 15, color: Colors.textMuted, marginTop: 32, fontVariant: ['tabular-nums'] },
  ghost: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 20, marginTop: 8 },
  ghostText: { fontSize: 14, fontWeight: '600', color: Colors.primaryDark },
  waveLabel: { fontSize: 13, fontWeight: '700', color: Colors.secondaryDark, letterSpacing: 0.5, marginBottom: 10 },
  track: { width: '100%', height: 10, borderRadius: 5, backgroundColor: Colors.border, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 5, backgroundColor: Colors.secondary },
  prompt: { fontSize: 20, fontWeight: '600', color: Colors.text, textAlign: 'center', lineHeight: 29, marginTop: 32 },
  groundHint: { fontSize: 14, color: Colors.textMuted, textAlign: 'center', marginBottom: 16 },
  groundRow: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 56, paddingHorizontal: 16, borderRadius: 16, backgroundColor: Colors.bgCard, borderWidth: 1, borderColor: Colors.border, marginBottom: 10 },
  groundRowOn: { backgroundColor: '#e8f6ef', borderColor: Colors.secondary },
  tick: { width: 26, height: 26, borderRadius: 13, borderWidth: 2, borderColor: Colors.border, alignItems: 'center', justifyContent: 'center' },
  tickOn: { backgroundColor: Colors.secondary, borderColor: Colors.secondary },
  groundText: { fontSize: 16, fontWeight: '600', color: Colors.text },
  ask: { fontSize: 22, fontWeight: '800', color: Colors.text, textAlign: 'center' },
  askSub: { fontSize: 14, color: Colors.textMuted, textAlign: 'center', lineHeight: 20, marginTop: 8, marginBottom: 24 },
  choice: { width: '100%', minHeight: 52, justifyContent: 'center', alignItems: 'center', borderRadius: 16, backgroundColor: Colors.bgCard, borderWidth: 1, borderColor: Colors.border, marginBottom: 10, paddingHorizontal: 12 },
  choicePressed: { backgroundColor: '#eef4fb' },
  choiceText: { fontSize: 15, fontWeight: '600', color: Colors.text, textAlign: 'center' },
  primary: { width: '100%', minHeight: 52, justifyContent: 'center', alignItems: 'center', borderRadius: 16, backgroundColor: Colors.primary, marginBottom: 10 },
  primaryText: { fontSize: 16, fontWeight: '700', color: Colors.white },
  doneIcon: { width: 64, height: 64, borderRadius: 32, backgroundColor: Colors.secondary, alignItems: 'center', justifyContent: 'center', marginBottom: 16 },
});
