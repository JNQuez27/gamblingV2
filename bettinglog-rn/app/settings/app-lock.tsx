import React, { useEffect, useState } from 'react';
import { View, Text, Pressable, StyleSheet, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Colors } from '@/constants/colors';
import BackHeader from '@/components/ui/BackHeader';
import LockPad from '@/components/ui/LockPad';
import { useDialog } from '@/components/ui/DialogProvider';
import { IconLock, IconCheck } from '@/components/ui/icons';
import { getLockType, setLock, clearLock, verify, checkNewSecret, type LockType } from '@/services/appLock';

const TYPES: { type: LockType; title: string; desc: string }[] = [
  { type: 'pin', title: 'PIN', desc: '4 to 6 digits' },
  { type: 'pattern', title: 'Pattern', desc: 'Connect at least 4 dots' },
  { type: 'password', title: 'Password', desc: '6+ characters, letters and numbers' },
];
const NAME: Record<LockType, string> = { pin: 'PIN', pattern: 'pattern', password: 'password' };

// Steps: home → (verify current, if changing/turning off) → pick type → enter
// → confirm. Nothing is saved until the second entry matches.
type Step =
  | { kind: 'home' }
  | { kind: 'verify'; then: 'change' | 'off' }
  | { kind: 'pick' }
  | { kind: 'enter'; type: LockType }
  | { kind: 'confirm'; type: LockType; first: string };

export default function AppLockScreen() {
  const dialog = useDialog();
  const [current, setCurrent] = useState<LockType | null>(null);
  const [step, setStep] = useState<Step>({ kind: 'home' });
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getLockType().then(setCurrent);
  }, []);

  const go = (s: Step) => {
    setError(null);
    setStep(s);
  };

  const onVerify = async (secret: string, then: 'change' | 'off') => {
    const r = await verify(secret);
    if (!r.ok) {
      setError(r.waitMs > 0 ? `Too many tries. Wait ${Math.ceil(r.waitMs / 1000)} seconds.` : `Wrong ${NAME[current!]}. ${r.triesLeft} tries left.`);
      return;
    }
    if (then === 'change') go({ kind: 'pick' });
    else {
      await clearLock();
      setCurrent(null);
      go({ kind: 'home' });
      dialog('App lock off', 'BettingLog will open without a lock.');
    }
  };

  const onEnter = (type: LockType, secret: string) => {
    const problem = checkNewSecret(type, secret);
    if (problem) return setError(problem);
    go({ kind: 'confirm', type, first: secret });
  };

  const onConfirm = async (type: LockType, first: string, secret: string) => {
    if (secret !== first) {
      setError(`That didn't match. Enter your new ${NAME[type]} again.`);
      setStep({ kind: 'enter', type });
      return;
    }
    await setLock(type, secret);
    setCurrent(type);
    go({ kind: 'home' });
    dialog('App lock on', `BettingLog now asks for your ${NAME[type]} when it opens.`);
  };

  let title = '';
  let body: React.ReactNode = null;
  if (step.kind === 'home') {
    body = (
      <>
        <View style={styles.status}>
          <View style={[styles.statusIcon, current && styles.statusIconOn]}>
            {current ? <IconCheck size={22} color={Colors.white} strokeWidth={3} /> : <IconLock size={22} color={Colors.primaryDark} />}
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.statusTitle}>{current ? `On · ${TYPES.find((t) => t.type === current)!.title}` : 'App lock is off'}</Text>
            <Text style={styles.statusText}>
              {current
                ? 'BettingLog asks for it when you open the app, and after it has been in the background for over a minute.'
                : "Add a lock so no one else can open your diary and logs - even if they know your phone's lock."}
            </Text>
          </View>
        </View>
        {current ? (
          <>
            <Option title="Change lock" desc="Pick a new PIN, pattern or password" onPress={() => go({ kind: 'verify', then: 'change' })} />
            <Option title="Turn off app lock" desc="Open BettingLog without a lock" danger onPress={() => go({ kind: 'verify', then: 'off' })} />
          </>
        ) : (
          <>
            <Text style={styles.section}>Choose a lock</Text>
            {TYPES.map((t) => (
              <Option key={t.type} title={t.title} desc={t.desc} onPress={() => go({ kind: 'enter', type: t.type })} />
            ))}
          </>
        )}
        <Text style={styles.note}>
          Your lock is saved only on this phone, scrambled (hashed) in its secure storage. If you forget it, you can sign out from the lock screen and sign back in.
        </Text>
      </>
    );
  } else if (step.kind === 'verify') {
    title = `Enter your current ${NAME[current!]}`;
    body = <LockPad key="verify" type={current!} onSubmit={(s) => onVerify(s, step.then)} submitLabel="Confirm" />;
  } else if (step.kind === 'pick') {
    title = 'Choose a new lock';
    body = TYPES.map((t) => <Option key={t.type} title={t.title} desc={t.desc} onPress={() => go({ kind: 'enter', type: t.type })} />);
  } else if (step.kind === 'enter') {
    title = step.type === 'pattern' ? 'Draw a pattern' : `Enter a new ${NAME[step.type]}`;
    body = <LockPad key={`enter-${step.type}`} type={step.type} onSubmit={(s) => onEnter(step.type, s)} />;
  } else {
    title = step.type === 'pattern' ? 'Draw it again to confirm' : `Confirm your ${NAME[step.type]}`;
    body = <LockPad key="confirm" type={step.type} onSubmit={(s) => onConfirm(step.type, step.first, s)} submitLabel="Save" />;
  }

  return (
    <SafeAreaView style={styles.root}>
      <BackHeader title="App Lock" />
      <ScrollView contentContainerStyle={{ padding: 24, paddingBottom: 32 }} keyboardShouldPersistTaps="handled">
        {title !== '' && (
          <>
            <Text style={styles.stepTitle}>{title}</Text>
            <Text style={styles.error} accessibilityLiveRegion="polite">
              {error ?? ' '}
            </Text>
          </>
        )}
        {body}
        {step.kind !== 'home' && (
          <Pressable onPress={() => go({ kind: 'home' })} style={({ pressed }) => [styles.cancel, pressed && { opacity: 0.6 }]} accessibilityRole="button">
            <Text style={styles.cancelText}>Cancel</Text>
          </Pressable>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function Option({ title, desc, onPress, danger = false }: { title: string; desc: string; onPress: () => void; danger?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.option, pressed && (danger ? styles.optionDangerPressed : styles.optionPressed)]}
      accessibilityRole="button"
    >
      <View style={{ flex: 1 }}>
        <Text style={[styles.optionTitle, danger && { color: '#dc2626' }]}>{title}</Text>
        <Text style={styles.optionDesc}>{desc}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.bg },
  status: { flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: Colors.bgCard, borderRadius: 16, padding: 16, borderWidth: 1, borderColor: Colors.border, marginBottom: 16 },
  statusIcon: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#eef4fb', alignItems: 'center', justifyContent: 'center' },
  statusIconOn: { backgroundColor: Colors.secondary },
  statusTitle: { fontSize: 16, fontWeight: '700', color: Colors.text },
  statusText: { fontSize: 13, color: Colors.textMuted, marginTop: 3, lineHeight: 19 },
  section: { fontSize: 12, fontWeight: '700', color: Colors.textMuted, letterSpacing: 1.2, paddingLeft: 4, marginBottom: 10 },
  option: { minHeight: 64, justifyContent: 'center', backgroundColor: Colors.bgCard, borderRadius: 16, paddingHorizontal: 16, paddingVertical: 12, borderWidth: 1, borderColor: Colors.border, marginBottom: 10 },
  optionPressed: { backgroundColor: '#eef4fb' },
  optionDangerPressed: { backgroundColor: '#fef2f2' },
  optionTitle: { fontSize: 15, fontWeight: '600', color: Colors.text },
  optionDesc: { fontSize: 12, color: Colors.textMuted, marginTop: 2 },
  note: { fontSize: 12, color: Colors.textLight, lineHeight: 17, marginTop: 8, paddingHorizontal: 4 },
  stepTitle: { fontSize: 18, fontWeight: '700', color: Colors.text, textAlign: 'center', marginTop: 8 },
  error: { fontSize: 13, color: '#c2410c', textAlign: 'center', minHeight: 20, marginTop: 6, marginBottom: 16 },
  cancel: { alignSelf: 'center', minHeight: 44, justifyContent: 'center', paddingHorizontal: 20, marginTop: 16 },
  cancelText: { fontSize: 14, fontWeight: '600', color: Colors.textMuted },
});
