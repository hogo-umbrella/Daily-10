import { Caveat_500Medium, Caveat_600SemiBold } from '@expo-google-fonts/caveat';
import {
  InstrumentSans_400Regular,
  InstrumentSans_500Medium,
  InstrumentSans_600SemiBold,
} from '@expo-google-fonts/instrument-sans';
import { Newsreader_400Regular, Newsreader_500Medium } from '@expo-google-fonts/newsreader';
import { useFonts } from 'expo-font';
import { Redirect, Stack, usePathname } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { startData } from '@/data';
import { prepareDb } from '@/data/db';
import { useSync, useSyncStatus } from '@/data/sync';
import { useReminderScheduler } from '@/notifications';
import { colors } from '@/theme';
import { DEV_TOOLS } from '@/devTools';

SplashScreen.preventAutoHideAsync();

// Open the database (migrations) and run the midnight rule before the first screen. No sample data.
// The website waits for its database worker first (WebRoot below).
const IS_WEB = Platform.OS === 'web';
if (!IS_WEB) startData();

export default function Root() {
  const [ready, setReady] = useState(!IS_WEB);
  useEffect(() => {
    if (ready) return;
    void prepareDb().then(() => {
      startData();
      setReady(true);
    });
  }, [ready]);
  return ready ? <RootLayout /> : null;
}

function RootLayout() {
  useReminderScheduler();
  useSync();
  const { signedIn } = useSyncStatus();
  const pathname = usePathname();
  const [loaded, error] = useFonts({
    InstrumentSans_400Regular,
    InstrumentSans_500Medium,
    InstrumentSans_600SemiBold,
    Newsreader_400Regular,
    Newsreader_500Medium,
    Caveat_500Medium,
    Caveat_600SemiBold,
  });

  useEffect(() => {
    if (loaded || error) SplashScreen.hideAsync();
  }, [loaded, error]);

  if (!loaded && !error) return null;
  // The website shows nothing of yours before signing in: every address leads to the sign-in page.
  // (Development and local checks only, DEV_TOOLS: localStorage okido_dev_open = 1 opens the screens without signing in.)
  const devOpen = DEV_TOOLS && Platform.OS === 'web' && window.localStorage.getItem('okido_dev_open') === '1';
  const webGate = Platform.OS === 'web' && !signedIn && !devOpen && pathname !== '/' && pathname !== '/auth';

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <StatusBar style="dark" />
      {webGate ? <Redirect href="/" /> : null}
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.bg },
        }}
      >
        <Stack.Screen name="index" />
        <Stack.Screen name="reminders" />
        <Stack.Screen name="(tabs)" options={{ animation: 'fade' }} />
        <Stack.Screen name="menu" options={{ animation: 'slide_from_bottom' }} />
        <Stack.Screen name="review" options={{ animation: 'slide_from_bottom' }} />
        <Stack.Screen name="auth" options={{ animation: 'none' }} />
      </Stack>
    </GestureHandlerRootView>
  );
}
