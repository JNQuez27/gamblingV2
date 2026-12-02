import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, Pressable, StyleSheet, AppState, KeyboardAvoidingView, Platform } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Colors } from '@/constants/colors';
import { IconLock } from '@/components/ui/icons';
import { useAuth } from '@/hooks/useAuth';
import { useDialog } from '@/components/ui/DialogProvider';
import LockPad from '@/components/ui/LockPad';
import { getLockType, verify, clearLock, LOCK_AFTER_MS, type LockType } from '@/services/appLock';

const NAME: Record<LockType, string> = { pin: 'PIN', pattern: 'pattern', password: 'password' };

// Covers the whole app while it's locked. Locks on launch and after the app
// has been in the background longer than LOCK_AFTER_MS (short trips - the
// photo picker, a phone call, the share sheet - don't re-lock). "Forgot?"
// signs out and removes the lock; signing back in restores everything.
export default function AppLockGate() {
  const { user, signOut } = useAuth();
  const dialog = useDialog();
  const [lockType, setLockType] = useState<LockType | null>(null);
  const [locked, setLocked] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [waitUntil, setWaitUntil] = useState(0);
  const [, tick] = useState(0);
  const leftAt = useRef<number | null>(null);

  const lockIfSet = useCallback(async () => {
    const t = await getLockType();
    setLockType(t);
    if (t) {
      setError(null);
      setLocked(true);
    }
  }, []);

  useEffect(() => {
    lockIfSet();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'background') leftAt.current = Date.now();
      if (state === 'active' && leftAt.current !== null) {
        const away = Date.now() - leftAt.current;
        leftAt.current = null;
        if (away > LOCK_AFTER_MS) lockIfSet();
      }
    });
    return () => sub.remove();
  }, [lockIfSet]);

  // Countdown while cooling down after too many wrong tries.
  useEffect(() => {
    if (waitUntil <= Date.now()) return;
    const id = setInterval(() => {
      tick((n) => n + 1);
      if (Date.now() >= waitUntil) {
        setWaitUntil(0);
        setError(null);
      }
    }, 1000);
    return () => clearInterval(id);
  }, [waitUntil]);

  const onSubmit = async (secret: string) => {
    const r = await verify(secret);
    if (r.ok) {
      setLocked(false);
      setError(null);
      return;
    }
    if (r.waitMs > 0) setWaitUntil(Date.now() + r.waitMs);
    else setError(`Wrong ${NAME[lockType!]}. ${r.triesLeft} ${r.triesLeft === 1 ? 'try' : 'tries'} left.`);
  };

  const forgot = () =>
    dialog(
      'Forgot your lock?',
      'You can sign out to remove the app lock. Your diary and logs are safe in your account - sign back in to see them.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Sign out',
          style: 'destructive',
          onPress: async () => {
            await clearLock();
            await signOut().catch(() => {});
            setLocked(false); // root layout then goes to login
          },
        },
      ],
    );

  if (!locked || !lockType) return null;
  const cooling = waitUntil > Date.now();
  return (
    <LinearGradient colors={Colors.headerGradient} style={styles.cover} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.inner}>
        <View style={styles.iconWrap}>
          <IconLock size={28} color={Colors.primaryDark} />
        </View>
        <Text style={styles.title}>BettingLog is locked</Text>
        <Text style={styles.sub}>{lockType === 'pattern' ? 'Draw your pattern' : `Enter your ${NAME[lockType]}`}</Text>
        <Text style={styles.error} accessibilityLiveRegion="polite">
          {cooling ? `Too many tries. Try again in ${Math.ceil((waitUntil - Date.now()) / 1000)}s.` : error ?? ' '}
        </Text>
        <LockPad type={lockType} onSubmit={onSubmit} disabled={cooling} submitLabel="Unlock" />
        {user && (
          <Pressable onPress={forgot} style={({ pressed }) => [styles.forgot, pressed && { opacity: 0.6 }]} accessibilityRole="button">
            <Text style={styles.forgotText}>Forgot? Sign out</Text>
          </Pressable>
        )}
      </KeyboardAvoidingView>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  cover: { ...StyleSheet.absoluteFillObject, zIndex: 1000, elevation: 1000 },
  inner: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32 },
  iconWrap: { width: 64, height: 64, borderRadius: 32, backgroundColor: 'rgba(255,255,255,0.7)', alignItems: 'center', justifyContent: 'center', marginBottom: 12 },
  title: { fontSize: 20, fontWeight: '700', color: Colors.text },
  sub: { fontSize: 14, color: Colors.textMuted, marginTop: 4 },
  error: { fontSize: 13, color: '#c2410c', minHeight: 20, marginTop: 10, marginBottom: 18, textAlign: 'center' },
  forgot: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 16, marginTop: 18 },
  forgotText: { fontSize: 14, fontWeight: '600', color: Colors.primaryDark },
});
