import { router, useLocalSearchParams, type Href } from 'expo-router';
import { useEffect } from 'react';
import { View } from 'react-native';
import { notifyChanged } from '@/data';
import { passDays, resetReviews, resetToSeed, seedLaterSamples } from '@/data/dev';
import { todayKey } from '@/lib/dates';

/**
 * Development test hook, opened by a link: exp://127.0.0.1:8081/--/dev?pass=1&go=/later
 * `pass=n` pretends n days have passed (stored dates move back, then midnight runs);
 * `go` is the screen to open afterwards; `reset=1` goes back to the clean sample data;
 * `reviews=reset` forgets review bars and finished reviews. Does nothing in a release build.
 */
export default function Dev() {
  const { pass, go, reset, reviews } = useLocalSearchParams<{ pass?: string; go?: string; reset?: string; reviews?: string }>();
  useEffect(() => {
    if (__DEV__) {
      if (reset === '1') resetToSeed(todayKey());
      if (reviews === 'reset') resetReviews();
      seedLaterSamples(todayKey());
      const n = Number(pass ?? 0);
      if (n > 0) passDays(n, todayKey());
      notifyChanged();
    }
    router.replace((go && go.startsWith('/') ? go : '/today') as Href);
  }, [pass, go, reset, reviews]);
  return <View />;
}
