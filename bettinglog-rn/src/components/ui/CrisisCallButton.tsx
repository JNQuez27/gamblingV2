import React from 'react';
import { TouchableOpacity, Text, StyleSheet, Linking } from 'react-native';
import { Colors } from '@/constants/colors';
import { useDialog } from '@/components/ui/DialogProvider';
import { IconPhone } from '@/components/ui/icons';

// NCMH Crisis Hotline (24/7, free, confidential). 1553 is the toll-free
// landline number; from a mobile phone the network-specific numbers connect.
// Source: NCMH via findahelpline.com, checked 2026-10-07.
const LINES = [
  { label: 'Globe / TM: 0917 899 8727', tel: '09178998727' },
  { label: 'Smart / TNT: 0919 057 1553', tel: '09190571553' },
  { label: 'Landline: 1553', tel: '1553' },
];

// Ask which NCMH number to call (per network), then open the phone dialer.
// Shared by the severe-result button and Profile → Emergency & Support.
export function openCrisisLines(dialog: ReturnType<typeof useDialog>) {
  dialog(
    'Talk to someone now',
    'The NCMH Crisis Hotline is free, confidential and open 24/7. Pick the number for your network:',
    [
      ...LINES.map((l) => ({ text: l.label, onPress: () => Linking.openURL(`tel:${l.tel}`).catch(() => {}) })),
      { text: 'Not now', style: 'cancel' as const },
    ],
  );
}

// Shown under Done on a severe PGSI / distress result: a quiet, optional offer
// to talk to the NCMH line (opens the phone dialer, nothing is sent). Kept
// low-key on purpose - a big "crisis" button there felt alarming/judgy.
export default function CrisisCallButton() {
  const dialog = useDialog();
  const open = () => openCrisisLines(dialog);
  return (
    <TouchableOpacity
      style={styles.btn}
      onPress={open}
      activeOpacity={0.85}
      accessibilityRole="button"
      accessibilityLabel="Want to talk to someone? Call the free NCMH helpline"
    >
      <IconPhone size={15} color={Colors.textMuted} />
      <Text style={styles.text}>Want to talk to someone? Free, 24/7</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  btn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 44,
    paddingHorizontal: 16,
    marginTop: 6,
  },
  text: { color: Colors.textMuted, fontSize: 13.5, fontWeight: '600', textDecorationLine: 'underline' },
});
