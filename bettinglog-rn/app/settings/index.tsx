import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  Pressable,
  StyleSheet,
  Switch,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter, useFocusEffect } from 'expo-router';
import Svg, { Polyline } from 'react-native-svg';
import { Colors } from '@/constants/colors';
import BackHeader from '@/components/ui/BackHeader';
import { useAuth } from '@/hooks/useAuth';
import { useDialog } from '@/components/ui/DialogProvider';
import { getNotificationPreferences, saveNotificationPreferences } from '@/services/notification.service';
import { getLockType, type LockType } from '@/services/appLock';
import type { NotificationPreferences } from '@/types/notification';
import {
  reportGamblingOpen,
  getMonitorPrefs,
  isNativeMonitorAvailable,
  enableBackgroundMonitoring,
  disableBackgroundMonitoring,
  enableWebsiteShield,
  disableWebsiteShield,
} from '@/services/gamblingDetection.service';
import {
  IconUser,
  IconWallet,
  IconLock,
  IconBell,
  IconLogOut,
  IconSmartphone,
  IconShield,
  IconClipboard,
  IconActivity,
  IconGlobe,
  IconBanknote,
} from '@/components/ui/icons';
import { getBaseBet, baseAmount, type BaseBet } from '@/services/baseBet';
import { peso } from '@/utils/mathEngine';
import { expo as appConfig } from '../../app.json';

const APP_VERSION = appConfig.version;

type RowIcon = React.ComponentType<{ size?: number; color?: string }>;

function SectionHeader({ children }: { children: React.ReactNode }) {
  return (
    <Text style={styles.sectionHeader}>{children}</Text>
  );
}

// Every row looks and reacts the same: icon tile, label + description, and
// the same press highlight. A row is either a link (chevron) or a switch -
// for switches the whole row toggles, not just the knob.
function SettingsRow({
  Icon,
  label,
  desc,
  danger = false,
  onPress,
  toggle,
}: {
  Icon: RowIcon;
  label: string;
  desc?: string;
  danger?: boolean;
  onPress?: () => void;
  toggle?: { value: boolean; onChange: (next: boolean) => void; disabled?: boolean };
}) {
  const disabled = toggle ? !!toggle.disabled : !onPress;
  const press = toggle ? () => toggle.onChange(!toggle.value) : onPress;
  return (
    <Pressable
      onPress={press}
      disabled={disabled}
      style={({ pressed }) => [styles.row, pressed && styles.rowPressed, disabled && toggle && styles.rowDisabled]}
      accessibilityRole={toggle ? 'switch' : 'button'}
      accessibilityState={toggle ? { checked: toggle.value, disabled } : { disabled }}
      accessibilityLabel={desc ? `${label}. ${desc}` : label}
    >
      <View style={[styles.rowIcon, danger && styles.rowIconDanger]}>
        <Icon size={18} color={danger ? '#dc2626' : Colors.primaryDark} />
      </View>
      <View style={styles.rowContent}>
        <Text style={[styles.rowLabel, danger && styles.rowLabelDanger]}>{label}</Text>
        {desc && <Text style={styles.rowDesc}>{desc}</Text>}
      </View>
      {toggle ? (
        <Switch
          value={toggle.value}
          disabled={toggle.disabled}
          onValueChange={toggle.onChange}
          trackColor={{ false: Colors.border, true: Colors.secondary }}
          thumbColor={Colors.white}
        />
      ) : (
        !danger && (
          <Svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke={Colors.textLight} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <Polyline points="9 18 15 12 9 6" />
          </Svg>
        )
      )}
    </Pressable>
  );
}

export default function SettingsScreen() {
  const router = useRouter();
  const { user, signOut } = useAuth();
  const dialog = useDialog();

  // Actually end the session: clear the persisted token so relaunching the app
  // returns to login. Without this, "Log Out" only navigated away while the
  // saved session stayed on disk, so a restart signed the user right back in.
  const handleLogout = async () => {
    // The root layout sends the user to login (and clears Back history).
    await signOut().catch(() => {});
  };

  // Notification reminders - saved to notification_preferences, and the OS
  // schedules kept in sync (daily 8 PM check-in, weekly Sunday 7 PM).
  const [prefs, setPrefs] = useState<NotificationPreferences>({ mathEngine: true, checklist: true, weeklyCheckin: true });
  const [prefsBusy, setPrefsBusy] = useState(false);
  useEffect(() => {
    getNotificationPreferences()
      .then((saved) => saved && setPrefs(saved))
      .catch(() => {});
  }, []);
  const setPref = async (key: 'checklist' | 'weeklyCheckin', value: boolean) => {
    if (!user) return;
    const prev = prefs;
    const next = { ...prefs, [key]: value };
    setPrefs(next);
    setPrefsBusy(true);
    try {
      await saveNotificationPreferences(user.id, next);
    } catch {
      setPrefs(prev); // couldn't save (offline?) - show the real state
      dialog('Could not save', 'Check your connection and try again.');
    } finally {
      setPrefsBusy(false);
    }
  };

  // App lock status (PIN / pattern / password), re-read when coming back
  // from the App Lock screen.
  // Also the usual bet (base gambling amount) from its screen.
  const [lockType, setLockType] = useState<LockType | null>(null);
  const [baseBet, setBaseBetState] = useState<BaseBet | null>(null);
  useFocusEffect(
    useCallback(() => {
      getLockType().then(setLockType);
      getBaseBet().then(setBaseBetState);
    }, []),
  );
  const LOCK_NAME: Record<LockType, string> = { pin: 'PIN', pattern: 'Pattern', password: 'Password' };

  // Background gambling monitoring (Mechanism 2). Reflects MonitorPrefs;
  // the switch is disabled when the native module isn't in this build.
  const monitorSupported = isNativeMonitorAvailable();
  const [monitoring, setMonitoring] = useState(false);
  const [monitorBusy, setMonitorBusy] = useState(false);

  // Website shield (Mechanism 3) - local DNS VPN, separate consent.
  const [shield, setShield] = useState(false);
  const [shieldBusy, setShieldBusy] = useState(false);

  useEffect(() => {
    getMonitorPrefs().then((p) => {
      setMonitoring(p.consentGranted && p.enabled);
      setShield(p.siteConsentGranted && p.siteEnabled);
    });
  }, []);

  const turnMonitoringOn = () => {
    // Consent step: explain exactly what it does before asking the OS.
    dialog(
      'Background monitoring',
      'BettingLog will watch which app is in the foreground and send you a ' +
        'supportive nudge when a gambling app opens. This needs the "Usage ' +
        'Access" permission - you\'ll grant it on the next screen. A quiet ' +
        '"Monitoring is on" notification stays visible while it runs. You can ' +
        'turn this off any time.',
      [
        { text: 'Not now', style: 'cancel' },
        {
          text: 'Continue',
          onPress: async () => {
            setMonitorBusy(true);
            try {
              const on = await enableBackgroundMonitoring();
              setMonitoring(on);
              if (!on) {
                dialog(
                  'Usage Access needed',
                  'Monitoring stays off until BettingLog is allowed in Settings → Usage Access.',
                );
              }
            } finally {
              setMonitorBusy(false);
            }
          },
        },
      ],
    );
  };

  const toggleMonitoring = async (next: boolean) => {
    if (next) {
      turnMonitoringOn();
      return;
    }
    setMonitorBusy(true);
    try {
      await disableBackgroundMonitoring();
      setMonitoring(false);
    } finally {
      setMonitorBusy(false);
    }
  };

  const startShield = (mode: 'detect' | 'block') => {
    setShieldBusy(true);
    (async () => {
      try {
        const on = await enableWebsiteShield(mode);
        setShield(on);
        if (!on) {
          dialog(
            'Shield not enabled',
            'The website shield stays off unless you approve the VPN request. ' +
              'If another VPN app is active, turn it off first - Android allows only one.',
          );
        }
      } finally {
        setShieldBusy(false);
      }
    })();
  };

  const turnShieldOn = () => {
    // Distinct consent: explain the local VPN and let the user pick the mode.
    dialog(
      'Website shield',
      'This runs a private on-device VPN that inspects only which sites you look ' +
        'up (DNS). Nothing is sent off your phone. When a gambling site is ' +
        'detected you get a nudge; in Block mode the site is stopped from loading. ' +
        'Android will ask you to approve the VPN on the next screen.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Detect only', onPress: () => startShield('detect') },
        { text: 'Block sites', onPress: () => startShield('block') },
      ],
    );
  };

  const toggleShield = async (next: boolean) => {
    if (next) {
      turnShieldOn();
      return;
    }
    setShieldBusy(true);
    try {
      await disableWebsiteShield();
      setShield(false);
    } finally {
      setShieldBusy(false);
    }
  };

  return (
    <SafeAreaView style={styles.root}>
      <BackHeader title="Settings" subtitle="Manage your preferences" />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>

        <View style={styles.body}>
          {/* Account */}
          <SectionHeader>Account</SectionHeader>
          <View style={styles.group}>
            <SettingsRow Icon={IconUser} label="Edit Profile" desc="Name, birthday, gender, bio" onPress={() => router.push('/settings/edit-profile')} />
            <View style={styles.divider} />
            <SettingsRow Icon={IconWallet} label="Spending Limit" desc="Set your monthly cap" onPress={() => router.push('/settings/spending-limit')} />
            <View style={styles.divider} />
            <SettingsRow Icon={IconSmartphone} label="Apps You Use" desc="Tune your Learn feed" onPress={() => router.push('/settings/gambling-apps')} />
            <View style={styles.divider} />
            <SettingsRow Icon={IconShield} label="Privacy Policy" desc="How your data is handled" onPress={() => router.push('/settings/privacy')} />
          </View>

          {/* Notifications */}
          <SectionHeader>Notifications</SectionHeader>
          <View style={styles.group}>
            <SettingsRow
              Icon={IconBell}
              label="Daily check-in reminder"
              desc="A gentle nudge every day at 8:00 PM"
              toggle={{ value: prefs.checklist, onChange: (v) => setPref('checklist', v), disabled: prefsBusy }}
            />
            <View style={styles.divider} />
            <SettingsRow
              Icon={IconClipboard}
              label="Weekly distress check-in"
              desc="Ten questions every Sunday at 7:00 PM"
              toggle={{ value: prefs.weeklyCheckin, onChange: (v) => setPref('weeklyCheckin', v), disabled: prefsBusy }}
            />
          </View>

          {/* Protection - gambling detection */}
          <SectionHeader>Protection</SectionHeader>
          <View style={styles.group}>
            <SettingsRow
              Icon={IconActivity}
              label="Background Monitoring"
              desc={monitorSupported ? 'Nudge me when a gambling app opens (uses Usage Access)' : 'Not available in this build'}
              toggle={{ value: monitoring, onChange: toggleMonitoring, disabled: !monitorSupported || monitorBusy }}
            />
            <View style={styles.divider} />
            <SettingsRow
              Icon={IconGlobe}
              label="Website Shield"
              desc={monitorSupported ? 'Detect or block gambling sites via a private on-device VPN' : 'Not available in this build'}
              toggle={{ value: shield, onChange: toggleShield, disabled: !monitorSupported || shieldBusy }}
            />
            <View style={styles.divider} />
            <SettingsRow
              Icon={IconBanknote}
              label="Usual Bet"
              desc={baseBet ? `About ${peso(baseAmount(baseBet))} per sitting · used in nudges` : 'Not set · tell us roughly what you bet'}
              onPress={() => router.push('/settings/usual-bet')}
            />
          </View>

          {/* Security */}
          <SectionHeader>Security</SectionHeader>
          <View style={styles.group}>
            <SettingsRow
              Icon={IconLock}
              label="App Lock"
              desc={lockType ? `On · ${LOCK_NAME[lockType]}` : 'Off · Add a PIN, pattern or password'}
              onPress={() => router.push('/settings/app-lock')}
            />
          </View>

          {/* Developer - only in dev builds. Verifies the detection → nudge
              pipeline without the native module. */}
          {__DEV__ && (
            <>
              <SectionHeader>Developer</SectionHeader>
              <View style={styles.group}>
                <SettingsRow
                  Icon={IconBell}
                  label="Send test nudge"
                  desc="Simulate opening BingoPlus"
                  onPress={() => { reportGamblingOpen('BingoPlus', 'app'); }}
                />
              </View>
            </>
          )}

          {/* Danger zone */}
          <SectionHeader>Session</SectionHeader>
          <View style={styles.group}>
            <SettingsRow Icon={IconLogOut} label="Log Out" danger onPress={handleLogout} />
          </View>

          <Text style={styles.version}>BettingLog v{APP_VERSION} • Made with care</Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.bg },
  scroll: { paddingBottom: 40 },
  body: { padding: 24, gap: 10 },
  sectionHeader: { fontSize: 12, fontWeight: '700', color: Colors.textMuted, letterSpacing: 1.2, paddingLeft: 4, marginTop: 8 },
  group: { backgroundColor: Colors.bgCard, borderRadius: 16, overflow: 'hidden', shadowColor: '#000', shadowOpacity: 0.04, shadowRadius: 8, elevation: 1 },
  divider: { height: 1, backgroundColor: Colors.border, marginLeft: 68 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14, paddingHorizontal: 16, minHeight: 60 },
  rowPressed: { backgroundColor: '#eef4fb' },
  rowDisabled: { opacity: 0.55 },
  rowIcon: { width: 38, height: 38, borderRadius: 10, backgroundColor: '#eef4fb', alignItems: 'center', justifyContent: 'center' },
  rowIconDanger: { backgroundColor: '#fee2e2' },
  rowContent: { flex: 1 },
  rowLabel: { fontSize: 15, fontWeight: '500', color: Colors.text },
  rowLabelDanger: { color: '#dc2626' },
  rowDesc: { fontSize: 12, color: Colors.textMuted, marginTop: 1 },
  version: { textAlign: 'center', fontSize: 12, color: Colors.textLight, marginTop: 8 },
});
