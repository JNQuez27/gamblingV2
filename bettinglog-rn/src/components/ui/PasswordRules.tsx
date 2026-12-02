import React from 'react';
import { Text, StyleSheet } from 'react-native';
import { Colors } from '@/constants/colors';
import { PASSWORD_RULES, passwordStrength } from '@/utils/profileEdits';

const STRENGTH_COLOR = { Weak: '#c53030', Medium: '#dd6b20', Strong: Colors.secondaryDark } as const;

// Under a new-password field: a coloured strength label (red / orange / green)
// plus, until it's Strong, the rules still missing - each drops off as it's met.
export function PasswordRules({ password }: { password: string }) {
  if (!password) return null;
  const strength = passwordStrength(password);
  const missing = PASSWORD_RULES.filter((r) => !r.ok(password)).map((r) => r.label);
  return (
    <Text style={styles.line} accessibilityLiveRegion="polite">
      <Text style={[styles.strength, { color: STRENGTH_COLOR[strength] }]}>{strength}</Text>
      {missing.length > 0 && ` · ${missing.join(', ')}`}
    </Text>
  );
}

const styles = StyleSheet.create({
  line: { marginTop: 6, fontSize: 12, color: Colors.textMuted },
  strength: { fontWeight: '700' },
});
