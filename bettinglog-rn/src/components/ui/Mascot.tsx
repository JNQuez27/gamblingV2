// src/components/ui/Mascot.tsx
//
// The app's mascot: the BettingLog dice character, alive rather than static.
// Idle it breathes - a slow float with a gentle tilt, as if hovering. Tapping
// it "rolls" the die: a full spin with a squash-and-stretch pop.
//
// Defaults to the simplified dice-only artwork, which stays readable down to
// 54px (journey map, onboarding). `expression` picks a face variant
// (neutral | smiling | happy | sad | pouting); `source` overrides the art
// entirely, which is how Logo reuses this for the full logo lockup.
// All animation is transform-only so it runs on the native driver.
import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, AccessibilityInfo } from 'react-native';

const ART = {
  neutral: require('../../../assets/mascot-simple.png'),
  smiling: require('../../../assets/mascot-smiling.png'),
  happy: require('../../../assets/mascot-happy.png'),
  sad: require('../../../assets/mascot-sad.png'),
  pouting: require('../../../assets/mascot-pouting.png'),
};

export type MascotExpression = keyof typeof ART;

export default function Mascot({
  size = 54,
  expression = 'neutral',
  source,
  interactive = true,
  waveKey,
  onPress,
}: {
  size?: number;
  /** Face variant. Ignored when `source` is given. */
  expression?: MascotExpression;
  /** Override the artwork entirely (e.g. the full logo art on login/splash). */
  source?: number;
  interactive?: boolean;
  /** Each new value plays a "hi" wave (a set value on mount waves on mount). */
  waveKey?: number;
  /** Replaces the tap-to-roll. */
  onPress?: () => void;
}) {
  const artSource = source ?? ART[expression];
  const idle = useRef(new Animated.Value(0)).current;
  const roll = useRef(new Animated.Value(0)).current;
  const wave = useRef(new Animated.Value(0)).current;
  const [reduceMotion, setReduceMotion] = useState(false);

  // Respect the OS "reduce motion" setting - this is a looping animation.
  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled().then((v) => alive && setReduceMotion(v));
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    return () => {
      alive = false;
      sub.remove();
    };
  }, []);

  useEffect(() => {
    if (reduceMotion) return;
    const loop = Animated.loop(
      Animated.timing(idle, {
        toValue: 1,
        duration: 3200,
        easing: Easing.inOut(Easing.ease),
        useNativeDriver: true,
      }),
    );
    loop.start();
    return () => loop.stop();
  }, [idle, reduceMotion]);

  // "Hi": a quick side-to-side wiggle with a little hop.
  useEffect(() => {
    if (waveKey === undefined || reduceMotion) return;
    wave.setValue(0);
    const anim = Animated.timing(wave, { toValue: 1, duration: 900, delay: 250, easing: Easing.out(Easing.quad), useNativeDriver: true });
    anim.start();
    return () => anim.stop();
  }, [waveKey, reduceMotion, wave]);
  const waveTilt = wave.interpolate({
    inputRange: [0, 0.2, 0.4, 0.6, 0.8, 1],
    outputRange: ['0deg', '-16deg', '14deg', '-10deg', '6deg', '0deg'],
  });
  const hop = wave.interpolate({ inputRange: [0, 0.15, 0.3, 1], outputRange: [0, -size * 0.12, 0, 0] });

  const float = idle.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, -size * 0.08, 0] });
  const tilt = idle.interpolate({
    inputRange: [0, 0.25, 0.5, 0.75, 1],
    outputRange: ['0deg', '-4deg', '0deg', '4deg', '0deg'],
  });

  // Tap: one full rotation with a pop on the way round.
  const spin = roll.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });
  const pop = roll.interpolate({ inputRange: [0, 0.35, 0.7, 1], outputRange: [1, 1.18, 0.93, 1] });

  const playRoll = () => {
    roll.setValue(0);
    Animated.timing(roll, {
      toValue: 1,
      duration: 700,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  };

  const art = (
    <Animated.Image
      source={artSource}
      style={{
        width: size,
        height: size,
        transform: [{ translateY: float }, { translateY: hop }, { rotate: tilt }, { rotate: waveTilt }, { rotate: spin }, { scale: pop }],
      }}
      resizeMode="contain"
      accessibilityLabel="BettingLog mascot"
    />
  );

  if (!interactive) return art;

  return (
    <Pressable
      onPress={onPress ?? playRoll}
      hitSlop={10}
      accessibilityRole="button"
      accessibilityLabel={onPress ? 'BettingLog mascot, tap to say hi' : 'BettingLog mascot, tap to roll'}
    >
      {art}
    </Pressable>
  );
}
