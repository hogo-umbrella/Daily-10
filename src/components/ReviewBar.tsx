import * as Haptics from 'expo-haptics';
import { router, type Href } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { runOnJS, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { notifyChanged, review, useDataVersion } from '@/data';
import { colors, fonts, layout } from '@/theme';

/**
 * The weekly review bar on Today: "This week is ready to review" (from Monday "Last week…")
 * + Start. Only with Remind me on, from the set day and time until two days later. A swipe
 * either way removes it for that week (the same is offered to VoiceOver).
 */
export function ReviewBar({ reduced }: { reduced: boolean }) {
  const version = useDataVersion();
  // Check again every 30 seconds so the bar appears at the set time while the app is open.
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setTick((n) => n + 1), 30_000);
    return () => clearInterval(t);
  }, []);
  const bar = useMemo(() => {
    void version;
    void tick;
    return review.currentBar(new Date());
  }, [version, tick]);

  const { width } = useWindowDimensions();
  const tx = useSharedValue(0);
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: tx.value }], opacity: 1 - Math.min(1, Math.abs(tx.value) / width) }));
  useEffect(() => {
    tx.set(0);
  }, [bar?.weekStart, tx]);

  if (!bar) return null;
  const week = bar.weekStart;

  const dismiss = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    review.dismissBar(week);
    notifyChanged();
  };

  const pan = Gesture.Pan()
    .activeOffsetX([-12, 12])
    .failOffsetY([-12, 12])
    .onUpdate((e) => {
      tx.set(e.translationX);
    })
    .onEnd((e) => {
      const x = tx.value;
      if (Math.abs(x) > 90 || Math.abs(e.velocityX) > 900) {
        const to = (x !== 0 ? Math.sign(x) : Math.sign(e.velocityX)) * width;
        tx.set(withTiming(to, { duration: reduced ? 0 : 160 }, () => runOnJS(dismiss)()));
      } else tx.set(withTiming(0, { duration: reduced ? 0 : 160 }));
    });

  return (
    <GestureDetector gesture={pan}>
      <Animated.View
        style={[styles.bar, style]}
        accessible
        accessibilityLabel={bar.text}
        accessibilityActions={[
          { name: 'activate', label: 'Start' },
          { name: 'remove', label: 'Remove for this week' },
        ]}
        onAccessibilityAction={(e) => {
          if (e.nativeEvent.actionName === 'remove') dismiss();
          else router.push(`/review?week=${week}` as Href);
        }}
      >
        <Text style={styles.text} numberOfLines={2}>
          {bar.text}
        </Text>
        <Pressable
          onPress={() => router.push(`/review?week=${week}` as Href)}
          accessibilityRole="button"
          accessibilityLabel="Start the weekly review"
          hitSlop={8}
          style={({ pressed }) => [styles.start, pressed && { opacity: 0.8 }]}
        >
          <Text style={styles.startText}>Start</Text>
        </Pressable>
      </Animated.View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  bar: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingLeft: 14,
    paddingRight: 6,
    paddingVertical: 4,
    borderRadius: layout.radius,
    backgroundColor: colors.greenTint,
  },
  text: { flexShrink: 1, fontFamily: fonts.ui600, fontSize: 14, color: colors.ink },
  start: {
    minHeight: 40,
    minWidth: 72,
    paddingHorizontal: 16,
    borderRadius: layout.radius,
    backgroundColor: colors.green,
    alignItems: 'center',
    justifyContent: 'center',
  },
  startText: { fontFamily: fonts.ui600, fontSize: 15, color: colors.card },
});
