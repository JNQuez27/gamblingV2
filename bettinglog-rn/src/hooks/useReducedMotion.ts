import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

// True when the user turned on "Remove animations" / Reduce Motion. Decorative
// motion (slides, wiggles, ripples) should be skipped when this is on.
export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setReduced).catch(() => {});
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduced);
    return () => sub.remove();
  }, []);
  return reduced;
}
