import React, { useState } from 'react';
import { View, Text, StyleSheet, ScrollView, Pressable, Linking, LayoutAnimation } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Colors } from '@/constants/colors';
import BackHeader from '@/components/ui/BackHeader';
import { useDialog } from '@/components/ui/DialogProvider';
import { deleteAccount } from '@/services/auth.service';
import { IconTrash, IconExternalLink, IconChevronRight } from '@/components/ui/icons';

// Privacy Policy, structured as the Philippine Data Privacy Act (RA 10173) and
// Google Play's User Data policy ask: who is responsible, what is collected,
// why, who else handles it, retention and deletion, the user's rights, and how
// to complain. Every statement here describes what the code actually does -
// update this screen whenever data handling changes.
const UPDATED = 'October 18, 2026';
const CONTACT_EMAIL = 'bettinglog@gmail.com'; // temporary team address

type Section = { title: string; body: string[] };

const SECTIONS: Section[] = [
  {
    title: 'Who we are',
    body: [
      'BettingLog is developed by the BettingLog Team, who are responsible for (the "personal information controller" of) the data described here.',
      `For any privacy question or request, email ${CONTACT_EMAIL}.`,
    ],
  },
  {
    title: 'What we collect',
    body: [
      'Account: your email, and the name, birthday, gender and bio you choose to add. If you sign in with Google, we receive your Google email and name.',
      'What you log: diary notes and moods, daily check-ins, spending you record, your monthly limit, your plan steps, and your answers to the PGSI and distress (K10) questionnaires.',
      'Because these describe your health and wellbeing, the law treats them as sensitive personal information. We collect them only with your consent - by choosing to log them.',
      'Only if you turn them on: Background Monitoring and Website Shield check, on your phone, which app opens and which websites are looked up. When a known gambling app or site is detected, only its name and the time are saved to your account. We never read your messages, photos or the content of pages you visit.',
      'With Background Monitoring on, BettingLog also looks at the names of the apps installed on your phone to spot ones that look like gambling apps (for example, names with "casino", "bet" or "sabong"). It asks you before treating one as gambling. This list is checked on your phone and is never uploaded - only an app you confirm, and only when you open it, is saved as above.',
    ],
  },
  {
    title: 'What stays on your phone only',
    body: [
      'Location: BettingLog does not use your location and does not ask for location permission. For local market prices you choose your town from a list yourself; only that town name is kept on your phone.',
      'Your profile photo, your milestone focus picks, App Lock, your answers about which installed apps are gambling apps, and an offline copy of your data are also kept on this phone only.',
    ],
  },
  {
    title: 'Why we use it',
    body: [
      'To run the app for you: show your streak, diary, trends, spending and milestones; send the reminders you switch on; and nudge you when a gambling app or site is detected.',
      'We do not sell your data, show ads, or use your data to profile you for anyone else.',
    ],
  },
  {
    title: 'Who else handles it',
    body: [
      'Supabase stores your account and logs on cloud servers, encrypted at rest (AES-256) and in transit (TLS). Supabase is SOC 2 Type 2 audited.',
      'Google handles sign-in if you choose "Continue with Google".',
      "To show a website's logo in your notifications and Visit Logs, the site's name (for example, a betting domain) is sent to Google's public icon service. No account details are sent with it.",
      'Market prices come from the Department of Agriculture (Bantay Presyo) and the Philippine Statistics Authority, and fuel prices from the Department of Energy. Nothing about you is sent to them.',
    ],
  },
  {
    title: 'How long we keep it',
    body: [
      'We keep your data for as long as you have an account. When you delete your account, it and everything linked to it - diary, check-ins, streaks, plans, spending, questionnaires and detection logs - is erased from our servers at once. It is not kept or archived.',
      'Data kept only on your phone is removed when you uninstall the app or clear its data.',
    ],
  },
  {
    title: 'Your rights',
    body: [
      'Under the Data Privacy Act you have the right to be informed, to object, to access your data, to correct it, to have it erased or blocked, to get a copy of it (data portability), and to be compensated for damages from a violation.',
      `You can correct your profile in Settings → Edit Profile and erase everything below. For access, a copy, or anything else, email ${CONTACT_EMAIL}.`,
      'You can also complain to the National Privacy Commission: privacy.gov.ph, info@privacy.gov.ph.',
    ],
  },
  {
    title: 'Keeping it safe',
    body: [
      'Every table is protected so your account can read only its own rows. The app carries only a public key; admin keys never leave the server.',
      'You can add an App Lock (PIN, pattern or password) in Settings. It is saved only on your phone, scrambled (hashed) in its secure storage - never the lock itself, and never sent anywhere.',
    ],
  },
  {
    title: 'Changes to this policy',
    body: ['If how we handle data changes, we will update this page and its date before the change takes effect.'],
  },
];

const SOURCES = [
  { label: 'Data Privacy Act of 2012 (RA 10173) - IRR, National Privacy Commission', url: 'https://privacy.gov.ph/wp-content/uploads/2023/06/IRR_RA-10173-as-amended.pdf' },
  { label: 'National Privacy Commission - filing a complaint', url: 'https://privacy.gov.ph/?p=21064' },
  { label: 'Google Play - account deletion requirements', url: 'https://support.google.com/googleplay/android-developer/answer/13327111' },
  { label: 'Supabase - security (encryption, SOC 2)', url: 'https://supabase.com/security' },
];

export default function PrivacyScreen() {
  const dialog = useDialog();

  // Each section expands / collapses on tap; the first one starts open so
  // the page doesn't look empty.
  const [open, setOpen] = useState<string[]>([SECTIONS[0].title]);
  const toggle = (title: string) => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setOpen((o) => (o.includes(title) ? o.filter((t) => t !== title) : [...o, title]));
  };
  const allOpen = open.length === SECTIONS.length;

  // Two-step confirm so an account is never deleted by an accidental tap.
  const reallyDelete = async () => {
    try {
      await deleteAccount(); // root layout then goes to login
    } catch (e: any) {
      dialog('Could not delete account', e?.message ?? 'Please try again.');
    }
  };
  const confirmDelete = () =>
    dialog('Are you sure?', 'Last chance - your account will be gone for good.', [
      { text: 'Keep my account', style: 'cancel' },
      { text: 'Delete forever', style: 'destructive', onPress: reallyDelete },
    ]);
  const startDelete = () =>
    dialog(
      'Delete account?',
      'This permanently deletes your account and everything in it - diary entries, streaks, plans, and check-ins. This cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Continue', style: 'destructive', onPress: confirmDelete },
      ],
    );

  return (
    <SafeAreaView style={styles.root}>
      <BackHeader title="Privacy Policy" />
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ padding: 24, paddingBottom: 24 }}>
        <View style={styles.topRow}>
          <Text style={styles.updated}>Last updated {UPDATED}</Text>
          <Pressable
            onPress={() => {
              LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
              setOpen(allOpen ? [] : SECTIONS.map((x) => x.title));
            }}
            hitSlop={8}
            style={({ pressed }) => [styles.expandAll, pressed && { opacity: 0.6 }]}
            accessibilityRole="button"
          >
            <Text style={styles.expandAllText}>{allOpen ? 'Collapse all' : 'Expand all'}</Text>
          </Pressable>
        </View>

        {SECTIONS.map((sec) => {
          const isOpen = open.includes(sec.title);
          return (
            <View key={sec.title} style={styles.card}>
              <Pressable
                onPress={() => toggle(sec.title)}
                style={({ pressed }) => [styles.cardHead, pressed && { opacity: 0.6 }]}
                accessibilityRole="button"
                accessibilityState={{ expanded: isOpen }}
                accessibilityLabel={sec.title}
              >
                <Text style={styles.cardTitle}>{sec.title}</Text>
                <View style={{ transform: [{ rotate: isOpen ? '90deg' : '0deg' }] }}>
                  <IconChevronRight size={18} color={Colors.textMuted} />
                </View>
              </Pressable>
              {isOpen &&
                sec.body.map((p, i) => (
                  <Text key={i} style={[styles.cardBody, { marginTop: i === 0 ? 6 : 8 }]}>
                    {p}
                  </Text>
                ))}
            </View>
          );
        })}

        {/* Sources */}
        <Text style={styles.sectionHeader}>Sources</Text>
        <View style={styles.card}>
          {SOURCES.map((s, i) => (
            <Pressable
              key={s.url}
              onPress={() => Linking.openURL(s.url).catch(() => {})}
              style={({ pressed }) => [styles.sourceRow, i > 0 && styles.sourceBorder, pressed && { opacity: 0.6 }]}
              accessibilityRole="link"
            >
              <Text style={styles.sourceText}>{s.label}</Text>
              <IconExternalLink size={14} color={Colors.primaryDark} />
            </Pressable>
          ))}
        </View>

        {/* Delete account - Google Play requires an in-app way to delete */}
        <Text style={styles.sectionHeader}>Delete your data</Text>
        <Pressable
          onPress={startDelete}
          style={({ pressed }) => [styles.deleteRow, pressed && styles.deletePressed]}
          accessibilityRole="button"
          accessibilityLabel="Delete account. This action cannot be undone"
        >
          <View style={styles.deleteIcon}>
            <IconTrash size={18} color="#dc2626" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.deleteLabel}>Delete Account</Text>
            <Text style={styles.deleteDesc}>Erases your account and all your data. This cannot be undone.</Text>
          </View>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.bg },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: -8, marginBottom: 10, paddingLeft: 4 },
  updated: { fontSize: 12, color: Colors.textMuted },
  expandAll: { minHeight: 36, justifyContent: 'center', paddingHorizontal: 4 },
  expandAllText: { fontSize: 13, fontWeight: '700', color: Colors.primaryDark },
  cardHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 28 },
  card: { backgroundColor: Colors.bgCard, borderRadius: 16, borderWidth: 1, borderColor: Colors.border, padding: 16, marginBottom: 12 },
  cardTitle: { flex: 1, fontSize: 15, fontWeight: '700', color: Colors.text },
  cardBody: { fontSize: 14, color: Colors.textMuted, lineHeight: 21 },
  sectionHeader: { fontSize: 12, fontWeight: '700', color: Colors.textMuted, letterSpacing: 1.2, paddingLeft: 4, marginTop: 12, marginBottom: 10 },
  sourceRow: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44, paddingVertical: 8 },
  sourceBorder: { borderTopWidth: 1, borderTopColor: Colors.border },
  sourceText: { flex: 1, fontSize: 13, color: Colors.primaryDark, lineHeight: 18 },
  // Same row shape and press tint as Settings, in the danger colors.
  deleteRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    minHeight: 60,
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 16,
    backgroundColor: Colors.bgCard,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  deletePressed: { backgroundColor: '#fef2f2' },
  deleteIcon: { width: 38, height: 38, borderRadius: 10, backgroundColor: '#fee2e2', alignItems: 'center', justifyContent: 'center' },
  deleteLabel: { fontSize: 15, fontWeight: '500', color: '#dc2626' },
  deleteDesc: { fontSize: 12, color: Colors.textMuted, marginTop: 1 },
});
