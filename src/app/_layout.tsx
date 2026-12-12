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
import { Platform, StyleSheet, Text, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { startData } from '@/data';
import { prepareDb } from '@/data/db';
import { holdDatabase } from '@/data/tabLock';
import { useSync, useSyncStatus } from '@/data/sync';
import { useReminderScheduler } from '@/notifications';
import { colors, fonts } from '@/theme';
import { DEV_TOOLS } from '@/devTools';

SplashScreen.preventAutoHideAsync();

// Open the database (migrations) and run the midnight rule before the first screen. No sample data.
// The website waits for its database worker first (WebRoot below).
const IS_WEB = Platform.OS === 'web';
if (!IS_WEB) startData();

export default function Root() {
  const [ready, setReady] = useState(!IS_WEB);
  const [otherTab, setOtherTab] = useState(false);
  useEffect(() => {
    if (ready) return;
    // Website: one tab at a time has the database (tabLock); a second tab waits with a message.
    void holdDatabase(() => setOtherTab(true))
      .then(() => prepareDb())
      .then(() => {
        startData();
        setOtherTab(false);
        setReady(true);
      });
  }, [ready]);
  if (otherTab) return <OtherTab />;
  return ready ? <RootLayout /> : null;
}

/** Website: Okido is already open in another tab of this browser. */
function OtherTab() {
  useFonts({ InstrumentSans_400Regular, Newsreader_500Medium });
  useEffect(() => {
    void SplashScreen.hideAsync();
  }, []);
  return (
    <View style={styles.otherTab}>
      <View style={styles.otherTabBox} accessibilityLiveRegion="polite">
        <Text style={styles.otherTabTitle} accessibilityRole="header">
          Okido is open in another tab
        </Text>
        <Text style={styles.otherTabText}>
          Use that tab, or close it: this one then opens by itself.
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  otherTab: { flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center', padding: 24 },
  otherTabBox: { maxWidth: 360, gap: 8 },
  otherTabTitle: { fontFamily: fonts.serif500, fontSize: 24, color: colors.ink },
  otherTabText: { fontFamily: fonts.ui400, fontSize: 15, lineHeight: 22, color: colors.mutedStrong },
});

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
        {/* No back swipe off the tabs: the left-edge swipe on Today is "previous day", never back to onboarding. */}
        <Stack.Screen name="(tabs)" options={{ animation: 'fade', gestureEnabled: false }} />
        {/* Website: pages change without sliding (a laptop has no cover screens). */}
        <Stack.Screen name="menu" options={{ animation: Platform.OS === 'web' ? 'none' : 'slide_from_bottom' }} />
        <Stack.Screen name="review" options={{ animation: Platform.OS === 'web' ? 'none' : 'slide_from_bottom' }} />
        <Stack.Screen name="auth" options={{ animation: 'none' }} />
      </Stack>
    </GestureHandlerRootView>
  );
}
