import { Stack, useRouter, type Href } from 'expo-router';
import { useEffect, useRef } from 'react';
import * as Notifications from 'expo-notifications';
import { StatusBar } from 'expo-status-bar';
import { View, Platform, UIManager } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useFonts, Nunito_400Regular, Nunito_700Bold, Nunito_800ExtraBold } from '@expo-google-fonts/nunito';
import AppProvider, { useAppContext } from '@/providers/app-provider';
import { DialogProvider } from '@/components/ui/DialogProvider';
import OfflineBanner from '@/components/ui/OfflineBanner';
import AppLockGate from '@/components/ui/AppLockGate';
import { useAuth } from '@/hooks/useAuth';

// Android (old architecture) needs this once for LayoutAnimation expand/collapse.
if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

function AppNav() {
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="index" />
      <Stack.Screen name="splash" />
      <Stack.Screen name="login" />
      <Stack.Screen name="auth" />
      <Stack.Screen name="forgot-password" />
      <Stack.Screen name="reset-password" />
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="settings/index" options={{ presentation: 'card' }} />
      <Stack.Screen name="visit-logs" options={{ presentation: 'card' }} />
      <Stack.Screen name="weekly-checkin" options={{ presentation: 'card' }} />
      <Stack.Screen name="assessment" options={{ presentation: 'card' }} />
      <Stack.Screen name="prices" options={{ presentation: 'card' }} />
      <Stack.Screen name="milestones" options={{ presentation: 'card' }} />
      <Stack.Screen name="settings/app-lock" options={{ presentation: 'card' }} />
      <Stack.Screen name="settings/usual-bet" options={{ presentation: 'card' }} />
    </Stack>
  );
}

function AppScaffold() {
  const { isOffline } = useAppContext();
  const router = useRouter();
  const { isAuthenticated } = useAuth();

  // Signed out (Log Out, Delete Account, lock-screen "Forgot?", expired
  // session): wipe the screen history so Back can't return to the app, then
  // show login. The one place every sign-out path routes through.
  const wasAuthed = useRef(false);
  useEffect(() => {
    if (wasAuthed.current && !isAuthenticated) {
      if (router.canDismiss()) router.dismissAll();
      router.replace('/login');
    }
    wasAuthed.current = isAuthenticated;
  }, [isAuthenticated, router]);

  // Tapping a reminder notification opens the screen it points to
  // (`data.route`), both while running and from a cold start.
  useEffect(() => {
    const go = (r?: Notifications.NotificationResponse | null) => {
      const route = r?.notification.request.content.data?.route;
      if (typeof route === 'string') router.push(route as Href);
    };
    Notifications.getLastNotificationResponseAsync().then((r) => setTimeout(() => go(r), 800)).catch(() => {});
    const sub = Notifications.addNotificationResponseReceivedListener(go);
    return () => sub.remove();
  }, [router]);

  return (
    <View style={{ flex: 1 }}>
      <StatusBar style={isOffline ? 'light' : 'dark'} />
      {/* Offline banner takes the status-bar area at the very top. */}
      <OfflineBanner />
      {/* The screens live in their OWN SafeAreaProvider so they re-measure the
          top inset from where they actually sit: below the banner (inset 0) when
          offline, or at the very top (normal inset) when online. This avoids the
          double-inset gap that a shared provider produced with native
          <SafeAreaView> screens. */}
      <View style={{ flex: 1 }}>
        <SafeAreaProvider>
          <AppNav />
        </SafeAreaProvider>
      </View>
      <AppLockGate />
    </View>
  );
}

export default function RootLayout() {
  // Brand wordmark font (BettingLog logo). Render regardless; the logo falls
  // back to the system font for the one frame before it loads.
  useFonts({ Nunito_400Regular, Nunito_700Bold, Nunito_800ExtraBold });

  return (
    <SafeAreaProvider>
      <AppProvider>
        <DialogProvider>
          <AppScaffold />
        </DialogProvider>
      </AppProvider>
    </SafeAreaProvider>
  );
}
