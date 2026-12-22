import { Redirect, router, useLocalSearchParams, type Href } from 'expo-router';
import { useEffect } from 'react';
import { View } from 'react-native';
import { notifyChanged } from '@/data';
import { freshWeek, passDays, resetReviews, resetToSeed, seedLaterSamples, seedRepeats, untickThisWeek } from '@/data/dev';
import { todayKey } from '@/lib/dates';
import { DEV_TOOLS } from '@/devTools';

/**
 * Development test hook, opened by a link: exp://127.0.0.1:8081/--/dev?pass=1&go=/later
 * `pass=n` pretends n days have passed (stored dates move back, then midnight runs);
 * `go` is the screen to open afterwards; `reset=1` goes back to the clean sample data;
 * `reviews=reset` forgets review bars and finished reviews; `untick=n` unticks the n latest habit
 * lines of this week; `repeats=1` adds repeating tasks, custom ones too; `freshweek=1` makes this week look just begun. Does nothing in a release build.
 */
function DevScreen() {
  const { pass, go, reset, reviews, untick, freshweek, repeats } = useLocalSearchParams<{
    pass?: string; go?: string; reset?: string; reviews?: string; untick?: string; freshweek?: string; repeats?: string;
  }>();
  useEffect(() => {
    if (DEV_TOOLS) {
      if (reset === '1') resetToSeed(todayKey());
      if (reviews === 'reset') resetReviews();
      seedLaterSamples(todayKey());
      if (repeats === '1') seedRepeats(todayKey());
      const n = Number(pass ?? 0);
      if (n > 0) passDays(n, todayKey());
      if (Number(untick ?? 0) > 0) untickThisWeek(Number(untick), todayKey());
      if (freshweek === '1') freshWeek(todayKey());
      notifyChanged();
    }
    router.replace((go && go.startsWith('/') ? go : '/today') as Href);
  }, [pass, go, reset, reviews, untick, freshweek, repeats]);
  return <View />;
}

/** Only in development: a release build (TestFlight, App Store) goes to the first screen. */
export default function Dev() {
  if (!DEV_TOOLS) return <Redirect href="/" />;
  return <DevScreen />;
}
