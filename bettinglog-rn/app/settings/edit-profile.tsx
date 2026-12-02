import React, { useEffect, useRef, useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, Pressable, StyleSheet, ScrollView, ActivityIndicator, Image } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { Colors } from '@/constants/colors';
import { useAuth } from '@/hooks/useAuth';
import { useAvatar } from '@/hooks/useAvatar';
import { useDialog } from '@/components/ui/DialogProvider';
import BackHeader from '@/components/ui/BackHeader';
import Mascot, { type MascotExpression } from '@/components/ui/Mascot';
import BirthdateField from '@/components/ui/BirthdateField';
import { IconPencil } from '@/components/ui/icons';
import { updateProfile, getMyBio } from '@/services/auth.service';
import { prettyDate, todayKey } from '@/utils/date';
import { unlocksOn, stampChanges, usernameProblem, EDIT_COOLDOWN_DAYS, type Lockable, type LockableValues } from '@/utils/profileEdits';

const GENDERS = [
  { value: 'male', label: 'Male' },
  { value: 'female', label: 'Female' },
  { value: 'prefer_not', label: 'Prefer not to say' },
];
const FIELD_NAME: Record<Lockable, string> = {
  first_name: 'First name',
  middle_name: 'Middle name',
  last_name: 'Last name',
  birthdate: 'Birthdate',
  gender: 'Gender',
};
const POUT = require('../../assets/mood/mood-pouting.png');
// What the mascot says when tapped (it waves each time; tap too fast and it pouts).
const HELLOS = ['Looking good!', 'Nice to see you again.', 'Take your time, no rush.', "You're doing great.", 'One calm day at a time.'];

// Edit photo, username, name, demographics and bio. Name, birthdate and gender
// lock for 2 weeks after each change (filling a blank is free); username, bio
// and photo can change anytime. See src/utils/profileEdits.ts.
export default function EditProfileScreen() {
  const router = useRouter();
  const dialog = useDialog();
  const { user, refresh } = useAuth();
  const avatar = useAvatar(user?.id);

  const [username, setUsername] = useState(user?.username ?? '');
  const [firstName, setFirstName] = useState(user?.firstName ?? '');
  const [middleName, setMiddleName] = useState(user?.middleName ?? '');
  const [lastName, setLastName] = useState(user?.lastName ?? '');
  const [birthdate, setBirthdate] = useState<string | null>(user?.birthdate ?? null);
  const [gender, setGender] = useState<string | null>(user?.gender ?? null);
  const [bio, setBio] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Mascot "hi": waves on open, and again on every tap with a new line.
  const [wave, setWave] = useState(0);
  const [hello, setHello] = useState<string | null>(null);
  const [face, setFace] = useState<MascotExpression>('smiling');
  const taps = useRef<number[]>([]);
  const sayHi = () => {
    const now = Date.now();
    taps.current = [...taps.current.filter((t) => now - t < 1500), now];
    const spam = taps.current.length >= 4;
    setFace(spam ? 'pouting' : 'happy');
    setHello(spam ? 'Hey, that tickles!' : HELLOS.filter((h) => h !== hello)[Math.floor(Math.random() * (HELLOS.length - 1))]);
    setWave((w) => w + 1);
  };

  useEffect(() => {
    getMyBio().then(setBio).catch(() => {});
  }, []);

  // What's saved now - the 2-week rule compares against this.
  const saved: LockableValues = {
    first_name: user?.firstName,
    middle_name: user?.middleName,
    last_name: user?.lastName,
    birthdate: user?.birthdate,
    gender: user?.gender,
  };
  const changedAt = user?.fieldChangedAt ?? {};
  const until = (f: Lockable) => unlocksOn(f, saved[f], changedAt);

  const write = async (fieldChangedAt: Record<string, string>) => {
    setSaving(true);
    setError(null);
    try {
      await updateProfile({ username, firstName, middleName, lastName, birthdate, gender, bio, fieldChangedAt });
      await refresh();
      router.back();
    } catch (e: any) {
      setError(e?.message ?? 'Could not save. Please try again.');
      setSaving(false);
    }
  };

  const save = () => {
    const problem = username.trim() ? usernameProblem(username) : null; // blank is allowed (greeting uses first name)
    if (problem) return setError(problem);
    if (!firstName.trim() || !lastName.trim()) return setError('First and last name are required.');
    const r = stampChanges(saved, { first_name: firstName, middle_name: middleName, last_name: lastName, birthdate, gender }, changedAt);
    if (r.changed.length === 0) return write(r.changedAt);
    const next = prettyDate(todayKey(new Date(Date.now() + EDIT_COOLDOWN_DAYS * 86_400_000)));
    dialog(
      'Save these changes?',
      `${r.changed.map((f) => FIELD_NAME[f]).join(', ')} can't be changed again until ${next}.`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Save', onPress: () => write(r.changedAt) },
      ],
    );
  };

  const initial = (username || firstName || user?.email || '?').charAt(0).toUpperCase();
  const lockedInput = (f: Lockable) => (until(f) ? [styles.input, styles.inputLocked] : styles.input);

  return (
    <SafeAreaView style={styles.root}>
      <BackHeader title="Edit profile" />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        {/* Photo banner - tap to change (kept on this phone only) */}
        <Pressable
          onPress={() => avatar.pick().catch(() => {})}
          style={({ pressed }) => [styles.banner, pressed && { opacity: 0.9 }]}
          accessibilityRole="button"
          accessibilityLabel="Change profile photo"
        >
          <LinearGradient colors={Colors.headerGradient} style={StyleSheet.absoluteFill} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} />
          {avatar.uri && <Image source={{ uri: avatar.uri }} style={StyleSheet.absoluteFill} blurRadius={20} />}
          {avatar.uri && <View style={[StyleSheet.absoluteFill, styles.bannerVeil]} />}
          <View style={styles.avatarRing}>
            {avatar.uri ? <Image source={{ uri: avatar.uri }} style={styles.avatar} /> : <Text style={styles.avatarInitial}>{initial}</Text>}
          </View>
          <View style={styles.photoPill}>
            <IconPencil size={13} color={Colors.primaryDark} />
            <Text style={styles.photoPillText}>{avatar.uri ? 'Change photo' : 'Add photo'}</Text>
          </View>
        </Pressable>

        {/* The 2-week rule, up front */}
        <View style={styles.notice}>
          <Mascot size={44} expression={face} waveKey={wave} onPress={sayHi} />
          <Text style={styles.noticeText}>
            <Text style={styles.noticeHi}>{hello ?? `Hi, ${username || firstName || 'there'}!`}</Text>
            {'\n'}Name, birthdate and gender can be changed once every {EDIT_COOLDOWN_DAYS / 7} weeks. Username, bio, photo and empty fields can be filled anytime.
          </Text>
        </View>

        <Field label="USERNAME" hint="Shown in your Home greeting. Leave blank to use your first name.">
          <TextInput
            style={styles.input}
            value={username}
            onChangeText={setUsername}
            placeholder="What should we call you?"
            placeholderTextColor={Colors.textLight}
            autoCapitalize="none"
            autoCorrect={false}
            maxLength={20}
          />
        </Field>

        <Field label="FIRST NAME" until={until('first_name')}>
          <TextInput style={lockedInput('first_name')} editable={!until('first_name')} value={firstName} onChangeText={setFirstName} placeholder="First name" placeholderTextColor={Colors.textLight} autoCapitalize="words" />
        </Field>

        <Field label="LAST NAME" until={until('last_name')}>
          <TextInput style={lockedInput('last_name')} editable={!until('last_name')} value={lastName} onChangeText={setLastName} placeholder="Last name" placeholderTextColor={Colors.textLight} autoCapitalize="words" />
        </Field>

        <Field label="MIDDLE NAME (OPTIONAL)" until={until('middle_name')}>
          <TextInput style={lockedInput('middle_name')} editable={!until('middle_name')} value={middleName} onChangeText={setMiddleName} placeholder="Middle name" placeholderTextColor={Colors.textLight} autoCapitalize="words" />
        </Field>

        <Field label="BIRTHDATE" until={until('birthdate')}>
          <BirthdateField value={birthdate} onChange={setBirthdate} disabled={!!until('birthdate')} />
        </Field>

        <Field label="GENDER" until={until('gender')}>
          <View style={styles.chips}>
            {GENDERS.map((g) => {
              const on = gender === g.value;
              const locked = !!until('gender');
              return (
                <TouchableOpacity
                  key={g.value}
                  style={[styles.chip, on && styles.chipOn, locked && styles.chipLocked]}
                  onPress={() => setGender(on ? null : g.value)}
                  disabled={locked}
                  activeOpacity={0.7}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on, disabled: locked }}
                  accessibilityLabel={g.label}
                >
                  <Text style={[styles.chipText, on && styles.chipTextOn, locked && { color: Colors.textMuted }]}>{g.label}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </Field>

        <Field label="BIO">
          <TextInput
            style={[styles.input, styles.multiline]}
            value={bio}
            onChangeText={setBio}
            placeholder="A short note to yourself…"
            placeholderTextColor={Colors.textLight}
            multiline
          />
        </Field>

        {error && <Text style={styles.error}>{error}</Text>}

        <TouchableOpacity style={[styles.save, saving && styles.saveDisabled]} onPress={save} disabled={saving} activeOpacity={0.85}>
          {saving ? <ActivityIndicator color={Colors.white} /> : <Text style={styles.saveText}>Save</Text>}
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}

// Label row; a locked field shows the pouting mascot and the date it opens.
function Field({ label, until, hint, children }: { label: string; until?: Date | null; hint?: string; children: React.ReactNode }) {
  return (
    <View style={styles.field}>
      <View style={styles.labelRow}>
        <Text style={styles.label}>{label}</Text>
        {until && (
          <View style={styles.lockBadge} accessibilityLabel={`Locked until ${prettyDate(todayKey(until))}`}>
            <Image source={POUT} style={styles.lockIcon} />
            <Text style={styles.lockText}>Until {prettyDate(todayKey(until))}</Text>
          </View>
        )}
      </View>
      {children}
      {hint && <Text style={styles.hint}>{hint}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.bg },
  scroll: { padding: 24, paddingTop: 8, paddingBottom: 40 },
  banner: { height: 168, borderRadius: 20, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', marginBottom: 16 },
  bannerVeil: { backgroundColor: 'rgba(255,255,255,0.25)' },
  avatarRing: {
    width: 96,
    height: 96,
    borderRadius: 48,
    borderWidth: 3,
    borderColor: Colors.white,
    backgroundColor: Colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatar: { width: '100%', height: '100%' },
  avatarInitial: { fontSize: 36, fontWeight: '700', color: Colors.primaryDark },
  photoPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 10,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.85)',
  },
  photoPillText: { fontSize: 13, fontWeight: '600', color: Colors.primaryDark },
  notice: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#eef4fb', borderRadius: 14, padding: 12, marginBottom: 20 },
  noticeHi: { fontWeight: '700', color: Colors.primaryDark },
  noticeText: { flex: 1, fontSize: 13, lineHeight: 18, color: Colors.text },
  field: { marginBottom: 16 },
  labelRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  label: { fontSize: 12, fontWeight: '700', color: Colors.textMuted, letterSpacing: 1 },
  lockBadge: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  lockIcon: { width: 20, height: 20 },
  lockText: { fontSize: 12, color: Colors.textMuted },
  hint: { fontSize: 12, color: Colors.textLight, marginTop: 6 },
  input: {
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: Colors.border,
    backgroundColor: Colors.bgCard,
    fontSize: 15,
    color: Colors.text,
  },
  inputLocked: { backgroundColor: '#e3e8ee', borderColor: '#d5dbe3', color: Colors.textMuted },
  multiline: { minHeight: 90, textAlignVertical: 'top' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  chip: {
    backgroundColor: Colors.bgCard,
    borderWidth: 1.5,
    borderColor: Colors.border,
    borderRadius: 22,
    paddingHorizontal: 16,
    paddingVertical: 11,
  },
  chipOn: { backgroundColor: Colors.primaryLight, borderColor: Colors.primary },
  chipLocked: { backgroundColor: '#e3e8ee', borderColor: '#d5dbe3' },
  chipText: { fontSize: 14, color: Colors.text },
  chipTextOn: { color: Colors.primaryDark, fontWeight: '600' },
  error: { color: '#c0392b', fontSize: 13, marginBottom: 12 },
  save: { backgroundColor: Colors.primary, borderRadius: 16, paddingVertical: 17, alignItems: 'center', marginTop: 4 },
  saveDisabled: { opacity: 0.7 },
  saveText: { color: Colors.white, fontSize: 16, fontWeight: '600' },
});
