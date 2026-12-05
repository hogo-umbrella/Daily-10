import { Stack } from 'expo-router';
import { colors } from '@/theme';

/** Later keeps the tab bar while you open the review list or a project card. */
export default function LaterLayout() {
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }} />;
}
