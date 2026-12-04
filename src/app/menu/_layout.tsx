import { Stack } from 'expo-router';
import { colors } from '@/theme';

export default function MenuLayout() {
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }} />
  );
}
