import { Stack } from 'expo-router';
import { colors } from '@/theme';

/** Progress keeps the tab bar while a resolution is open. */
export default function ProgressLayout() {
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }} />;
}
