import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Circle, Path } from 'react-native-svg';
import { Colors } from '@/constants/colors';
import { Logo } from '@/components/ui/Logo';
import { useAuth } from '@/hooks/useAuth';
import { signUpWithEmail, signInWithGoogle, friendlyAuthError, updateProfile } from '@/services/auth.service';
import { usernameProblem, emailProblem, passwordProblem } from '@/utils/profileEdits';
import { PasswordRules } from '@/components/ui/PasswordRules';

type AuthMode = 'login' | 'signup';

function EyeIcon({ open, color }: { open: boolean; color: string }) {
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
      <Path d="M1.5 12S5.5 5 12 5s10.5 7 10.5 7-4 7-10.5 7S1.5 12 1.5 12z" stroke={color} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
      <Circle cx={12} cy={12} r={3} stroke={color} strokeWidth={1.8} />
      {!open && <Path d="M4 4 L20 20" stroke={color} strokeWidth={1.8} strokeLinecap="round" />}
    </Svg>
  );
}

export default function LoginScreen() {
  const [mode, setMode] = useState<AuthMode>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [username, setUsername] = useState('');
  const [firstName, setFirstName] = useState('');
  const [middleName, setMiddleName] = useState('');
  const [lastName, setLastName] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();
  const { signIn } = useAuth();

  const handleSubmit = async () => {
    const badEmail = emailProblem(email);
    if (badEmail) {
      setError(badEmail);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      if (mode === 'login') {
        await signIn(email.trim(), password);
        router.replace('/(tabs)/home');
      } else {
        const problem =
          usernameProblem(username) ??
          passwordProblem(password) ??
          (confirm !== password ? 'Passwords don’t match.' : null);
        if (problem || !firstName.trim() || !lastName.trim()) {
          setError(problem ?? 'First and last name are required.');
          setLoading(false);
          return;
        }
        // New account: capture the name, then onboarding collects the rest.
        await signUpWithEmail(email.trim(), password, {
          username,
          firstName,
          middleName,
          lastName,
        });
        await signIn(email.trim(), password);
        await updateProfile({ username }).catch(() => {}); // metadata already has it
        router.replace('/onboarding/problem');
      }
    } catch (e: any) {
      setError(friendlyAuthError(e));
    } finally {
      setLoading(false);
    }
  };

  const handleGoogle = async () => {
    setLoading(true);
    setError(null);
    try {
      const { signedIn, isNewUser } = await signInWithGoogle();
      if (signedIn) router.replace(isNewUser ? '/onboarding/problem' : '/(tabs)/home');
    } catch (e: any) {
      setError(friendlyAuthError(e));
    } finally {
      setLoading(false);
    }
  };

  const toggleMode = () => {
    setMode((m) => (m === 'login' ? 'signup' : 'login'));
    setError(null);
  };

  return (
    <LinearGradient colors={['#e8f4fd', '#f0f4f8', '#e8f0ee']} style={styles.root} start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }}>
      <SafeAreaView style={styles.safe}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
          <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            {/* Header */}
            <View style={styles.header}>
              <Logo size={150} />
              <View style={{ height: 18 }} />
              <Text style={styles.headline}>{mode === 'login' ? 'Welcome back' : 'Create your space'}</Text>
              <Text style={styles.subheadline}>
                {mode === 'login' ? 'Your reflections are waiting for you.' : 'A calm place for self-awareness starts here.'}
              </Text>
            </View>

            {/* Card */}
            <View style={styles.card}>
              {/* OAuth - Google only */}
              <TouchableOpacity
                onPress={handleGoogle}
                disabled={loading}
                style={styles.oauthBtn}
                activeOpacity={0.8}
                accessibilityRole="button"
                accessibilityLabel="Continue with Google"
              >
                <Svg width={20} height={20} viewBox="0 0 24 24">
                  <Path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                  <Path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                  <Path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                  <Path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
                </Svg>
                <Text style={styles.oauthText}>Continue with Google</Text>
              </TouchableOpacity>

              {/* Divider */}
              <View style={styles.divider}>
                <View style={styles.dividerLine} />
                <Text style={styles.dividerText}>or</Text>
                <View style={styles.dividerLine} />
              </View>

              {/* Form */}
              <View style={styles.form}>
                {mode === 'signup' && (
                  <>
                    <View style={styles.field}>
                      <Text style={styles.label}>USERNAME</Text>
                      <TextInput
                        style={styles.input}
                        value={username}
                        onChangeText={setUsername}
                        placeholder="Choose a username"
                        placeholderTextColor={Colors.textLight}
                        autoCapitalize="none"
                        autoCorrect={false}
                        maxLength={20}
                      />
                    </View>
                    <View style={styles.field}>
                      <Text style={styles.label}>FIRST NAME</Text>
                      <TextInput
                        style={styles.input}
                        value={firstName}
                        onChangeText={setFirstName}
                        placeholder="First name"
                        placeholderTextColor={Colors.textLight}
                        autoCapitalize="words"
                        autoCorrect={false}
                      />
                    </View>
                    <View style={styles.field}>
                      <Text style={styles.label}>LAST NAME</Text>
                      <TextInput
                        style={styles.input}
                        value={lastName}
                        onChangeText={setLastName}
                        placeholder="Last name"
                        placeholderTextColor={Colors.textLight}
                        autoCapitalize="words"
                        autoCorrect={false}
                      />
                    </View>
                    <View style={styles.field}>
                      <Text style={styles.label}>MIDDLE NAME (OPTIONAL)</Text>
                      <TextInput
                        style={styles.input}
                        value={middleName}
                        onChangeText={setMiddleName}
                        placeholder="Middle name"
                        placeholderTextColor={Colors.textLight}
                        autoCapitalize="words"
                        autoCorrect={false}
                      />
                    </View>
                  </>
                )}

                <View style={styles.field}>
                  <Text style={styles.label}>EMAIL</Text>
                  <TextInput
                    style={styles.input}
                    value={email}
                    onChangeText={setEmail}
                    placeholder="you@example.com"
                    placeholderTextColor={Colors.textLight}
                    keyboardType="email-address"
                    autoCapitalize="none"
                    autoCorrect={false}
                  />
                </View>

                <View style={styles.field}>
                  <Text style={styles.label}>PASSWORD</Text>
                  <View style={styles.passwordWrap}>
                    <TextInput
                      style={[styles.input, styles.passwordInput]}
                      value={password}
                      onChangeText={setPassword}
                      placeholder="••••••••"
                      placeholderTextColor={Colors.textLight}
                      secureTextEntry={!showPass}
                    />
                    <TouchableOpacity
                      style={styles.eyeBtn}
                      onPress={() => setShowPass((s) => !s)}
                      hitSlop={10}
                      accessibilityRole="button"
                      accessibilityLabel={showPass ? 'Hide password' : 'Show password'}
                    >
                      <EyeIcon open={showPass} color={Colors.textMuted} />
                    </TouchableOpacity>
                  </View>
                  {mode !== 'login' && (
                    <PasswordRules password={password} />
                  )}
                  {mode === 'login' && (
                    <TouchableOpacity style={styles.forgotWrap} onPress={() => router.push('/forgot-password')} hitSlop={8} activeOpacity={0.6} accessibilityRole="button" accessibilityLabel="Forgot password">
                      <Text style={styles.forgot}>Forgot password</Text>
                    </TouchableOpacity>
                  )}
                </View>

                {mode !== 'login' && (
                  <View style={styles.field}>
                    <Text style={styles.label}>CONFIRM PASSWORD</Text>
                    <TextInput
                      style={styles.input}
                      value={confirm}
                      onChangeText={setConfirm}
                      placeholder="Re-enter your password"
                      placeholderTextColor={Colors.textLight}
                      secureTextEntry={!showPass}
                      accessibilityLabel="Confirm password"
                    />
                    {confirm.length > 0 && (
                      <Text style={[styles.match, confirm === password && styles.matchOk]}>
                        {confirm === password ? '✓  Passwords match' : '✕  Passwords don’t match'}
                      </Text>
                    )}
                  </View>
                )}

                {error && <Text style={styles.error}>{error}</Text>}

                <LinearGradient
                  colors={loading ? [Colors.primaryLight, Colors.primaryLight] : [Colors.primaryDark, Colors.primary]}
                  style={styles.submitBtn}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                >
                  <TouchableOpacity
                    onPress={handleSubmit}
                    disabled={loading}
                    style={styles.submitTouchable}
                    activeOpacity={0.85}
                    accessibilityRole="button"
                    accessibilityLabel={mode === 'login' ? 'Log in' : 'Create account'}
                    accessibilityState={{ disabled: loading, busy: loading }}
                  >
                    {loading ? (
                      <ActivityIndicator color={Colors.white} />
                    ) : (
                      <Text style={styles.submitText}>{mode === 'login' ? 'Log In' : 'Create Account'}</Text>
                    )}
                  </TouchableOpacity>
                </LinearGradient>

                {/* Switch mode: underlined, brand-colored link below the button */}
                <View style={styles.switchRow}>
                  <Text style={styles.switchText}>
                    {mode === 'login' ? "Don't have an account? " : 'Already have an account? '}
                  </Text>
                  <TouchableOpacity onPress={toggleMode} hitSlop={8} activeOpacity={0.6} accessibilityRole="button" accessibilityLabel={mode === 'login' ? 'Sign up' : 'Log in'}>
                    <Text style={styles.switchLink}>{mode === 'login' ? 'Sign Up' : 'Log In'}</Text>
                  </TouchableOpacity>
                </View>
              </View>

              {mode === 'signup' && (
                <Text style={styles.terms}>
                  By signing up, you agree to our{' '}
                  <Text style={styles.termsLink}>Terms</Text>
                  {' '}and{' '}
                  <Text style={styles.termsLink}>Privacy Policy</Text>.
                </Text>
              )}
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  safe: { flex: 1 },
  scroll: { flexGrow: 1 },
  header: { padding: 28, paddingTop: 20, alignItems: 'center' },
  headline: { fontSize: 26, fontWeight: '700', color: Colors.text, marginBottom: 6, letterSpacing: -0.5 },
  subheadline: { fontSize: 15, color: Colors.textMuted, textAlign: 'center' },
  card: {
    flex: 1,
    backgroundColor: Colors.white,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    padding: 28,
    paddingBottom: 40,
    shadowColor: '#000',
    shadowOpacity: 0.06,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: -4 },
    elevation: 8,
  },
  oauthBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingVertical: 14,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: Colors.border,
    backgroundColor: Colors.white,
  },
  oauthText: { fontSize: 15, fontWeight: '500', color: Colors.text },
  divider: { flexDirection: 'row', alignItems: 'center', gap: 12, marginVertical: 20 },
  dividerLine: { flex: 1, height: 1, backgroundColor: Colors.border },
  dividerText: { fontSize: 13, color: Colors.textLight },
  form: { gap: 14 },
  field: {},
  label: { fontSize: 12, fontWeight: '700', color: Colors.textMuted, marginBottom: 6, letterSpacing: 1 },
  input: {
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: Colors.border,
    backgroundColor: Colors.bg,
    fontSize: 15,
    color: Colors.text,
  },
  passwordWrap: { position: 'relative', justifyContent: 'center' },
  passwordInput: { paddingRight: 48 },
  match: { marginTop: 6, fontSize: 12, color: '#c53030' },
  matchOk: { color: Colors.secondaryDark, fontWeight: '600' },
  eyeBtn: { position: 'absolute', right: 12, top: 0, bottom: 0, justifyContent: 'center', paddingHorizontal: 2 },
  forgotWrap: { alignSelf: 'flex-end', marginTop: 8 },
  forgot: { fontSize: 13, color: Colors.primary, fontWeight: '500' },
  submitBtn: { borderRadius: 14, overflow: 'hidden', marginTop: 8 },
  submitTouchable: { paddingVertical: 17, alignItems: 'center' },
  submitText: { color: Colors.white, fontSize: 16, fontWeight: '600', letterSpacing: 0.3 },
  switchRow: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', marginTop: 18 },
  switchText: { fontSize: 14, color: Colors.textMuted },
  switchLink: { fontSize: 14, color: Colors.primary, fontWeight: '700', textDecorationLine: 'underline' },
  error: { color: '#c0392b', fontSize: 13, textAlign: 'center', marginTop: 4 },
  terms: { textAlign: 'center', fontSize: 12, color: Colors.textLight, marginTop: 16, lineHeight: 20 },
  termsLink: { color: Colors.primary },
});
