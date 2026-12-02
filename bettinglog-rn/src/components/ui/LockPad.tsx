import React, { useMemo, useRef, useState } from 'react';
import { View, Text, Pressable, TextInput, StyleSheet, PanResponder } from 'react-native';
import Svg, { Circle, Line } from 'react-native-svg';
import { Colors } from '@/constants/colors';
import type { LockType } from '@/services/appLock';
import { IconCheck } from '@/components/ui/icons';

// One input for every lock type: a number pad (PIN), a 3x3 dot grid you draw
// on (pattern, encoded "0-1-2-5"), or a text field (password). Calls
// onSubmit with the secret and clears itself.
export default function LockPad({
  type,
  onSubmit,
  disabled = false,
  submitLabel = 'Continue',
}: {
  type: LockType;
  onSubmit: (secret: string) => void;
  disabled?: boolean;
  submitLabel?: string;
}) {
  if (type === 'pin') return <PinPad onSubmit={onSubmit} disabled={disabled} />;
  if (type === 'pattern') return <PatternPad onSubmit={onSubmit} disabled={disabled} />;
  return <PasswordPad onSubmit={onSubmit} disabled={disabled} submitLabel={submitLabel} />;
}

// ── PIN ──────────────────────────────────────────────────────────
const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'del', '0', 'ok'];

function PinPad({ onSubmit, disabled }: { onSubmit: (s: string) => void; disabled: boolean }) {
  const [pin, setPin] = useState('');
  const press = (k: string) => {
    if (disabled) return;
    if (k === 'del') setPin((p) => p.slice(0, -1));
    else if (k === 'ok') {
      if (pin.length >= 4) {
        onSubmit(pin);
        setPin('');
      }
    } else if (pin.length < 6) setPin((p) => p + k);
  };
  return (
    <View style={styles.center}>
      <View style={styles.dots} accessibilityLabel={`${pin.length} digits entered`}>
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <View key={i} style={[styles.dot, i < pin.length && styles.dotOn, i >= 4 && i >= pin.length && styles.dotOptional]} />
        ))}
      </View>
      <View style={styles.keys}>
        {KEYS.map((k) => (
          <Pressable
            key={k}
            onPress={() => press(k)}
            disabled={disabled || (k === 'ok' && pin.length < 4)}
            style={({ pressed }) => [
              styles.key,
              k === 'ok' && styles.keyOk,
              k === 'ok' && pin.length < 4 && { opacity: 0.35 },
              pressed && styles.keyPressed,
            ]}
            accessibilityRole="button"
            accessibilityLabel={k === 'del' ? 'Delete' : k === 'ok' ? 'Enter' : k}
          >
            {k === 'ok' ? (
              <IconCheck size={22} color={Colors.white} strokeWidth={2.5} />
            ) : (
              <Text style={styles.keyText}>{k === 'del' ? '⌫' : k}</Text>
            )}
          </Pressable>
        ))}
      </View>
    </View>
  );
}

// ── Pattern ──────────────────────────────────────────────────────
const SIZE = 264;
const CELL = SIZE / 3;
const HIT = 34; // finger must come this close to a dot's centre
const centre = (i: number) => ({ x: (i % 3) * CELL + CELL / 2, y: Math.floor(i / 3) * CELL + CELL / 2 });

function PatternPad({ onSubmit, disabled }: { onSubmit: (s: string) => void; disabled: boolean }) {
  const [path, setPath] = useState<number[]>([]);
  const [finger, setFinger] = useState<{ x: number; y: number } | null>(null);
  const pathRef = useRef<number[]>([]);
  const submitRef = useRef(onSubmit);
  submitRef.current = onSubmit;

  const hitTest = (x: number, y: number) => {
    for (let i = 0; i < 9; i++) {
      const c = centre(i);
      if (Math.hypot(c.x - x, c.y - y) < HIT && !pathRef.current.includes(i)) {
        pathRef.current = [...pathRef.current, i];
        setPath(pathRef.current);
      }
    }
    setFinger({ x, y });
  };

  const responder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => !disabled,
        onMoveShouldSetPanResponder: () => !disabled,
        onPanResponderGrant: (e) => {
          pathRef.current = [];
          setPath([]);
          hitTest(e.nativeEvent.locationX, e.nativeEvent.locationY);
        },
        onPanResponderMove: (e) => hitTest(e.nativeEvent.locationX, e.nativeEvent.locationY),
        onPanResponderRelease: () => {
          const p = pathRef.current;
          setFinger(null);
          if (p.length > 0) submitRef.current(p.join('-'));
          pathRef.current = [];
          setTimeout(() => setPath([]), 250);
        },
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [disabled],
  );

  const last = path.length ? centre(path[path.length - 1]) : null;
  return (
    <View style={styles.center}>
      <View style={{ width: SIZE, height: SIZE }} {...responder.panHandlers} accessibilityLabel="Draw your pattern">
        <Svg width={SIZE} height={SIZE} pointerEvents="none">
          {path.slice(1).map((d, i) => {
            const a = centre(path[i]);
            const b = centre(d);
            return <Line key={i} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={Colors.primary} strokeWidth={5} strokeLinecap="round" />;
          })}
          {last && finger && <Line x1={last.x} y1={last.y} x2={finger.x} y2={finger.y} stroke={Colors.primary} strokeWidth={5} strokeLinecap="round" opacity={0.5} />}
          {Array.from({ length: 9 }, (_, i) => {
            const c = centre(i);
            const on = path.includes(i);
            return (
              <React.Fragment key={i}>
                {on && <Circle cx={c.x} cy={c.y} r={22} fill={Colors.primary} opacity={0.18} />}
                <Circle cx={c.x} cy={c.y} r={on ? 10 : 8} fill={on ? Colors.primaryDark : Colors.textLight} />
              </React.Fragment>
            );
          })}
        </Svg>
      </View>
    </View>
  );
}

// ── Password ─────────────────────────────────────────────────────
function PasswordPad({ onSubmit, disabled, submitLabel }: { onSubmit: (s: string) => void; disabled: boolean; submitLabel: string }) {
  const [value, setValue] = useState('');
  const submit = () => {
    if (!value || disabled) return;
    onSubmit(value);
    setValue('');
  };
  return (
    <View style={styles.center}>
      <TextInput
        style={styles.input}
        value={value}
        onChangeText={setValue}
        secureTextEntry
        autoCapitalize="none"
        autoCorrect={false}
        editable={!disabled}
        placeholder="Password"
        placeholderTextColor={Colors.textLight}
        onSubmitEditing={submit}
        returnKeyType="done"
        accessibilityLabel="Password"
      />
      <Pressable
        onPress={submit}
        disabled={!value || disabled}
        style={({ pressed }) => [styles.primary, (!value || disabled) && { opacity: 0.4 }, pressed && { opacity: 0.8 }]}
        accessibilityRole="button"
      >
        <Text style={styles.primaryText}>{submitLabel}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', width: '100%' },
  dots: { flexDirection: 'row', gap: 14, marginBottom: 28 },
  dot: { width: 14, height: 14, borderRadius: 7, borderWidth: 2, borderColor: Colors.primaryDark },
  dotOn: { backgroundColor: Colors.primaryDark },
  dotOptional: { borderStyle: 'dashed', borderColor: Colors.textLight },
  keys: { flexDirection: 'row', flexWrap: 'wrap', width: 264, gap: 12, justifyContent: 'center' },
  key: { width: 72, height: 72, borderRadius: 36, backgroundColor: Colors.bgCard, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: Colors.border },
  keyOk: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  keyPressed: { backgroundColor: '#eef4fb' },
  keyText: { fontSize: 26, fontWeight: '600', color: Colors.text },
  input: {
    width: '100%',
    minHeight: 52,
    paddingHorizontal: 16,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: Colors.border,
    backgroundColor: Colors.bgCard,
    fontSize: 16,
    color: Colors.text,
  },
  primary: { marginTop: 14, width: '100%', minHeight: 52, borderRadius: 16, backgroundColor: Colors.primary, alignItems: 'center', justifyContent: 'center' },
  primaryText: { color: Colors.white, fontSize: 16, fontWeight: '700' },
});
