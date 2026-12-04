import { useLocalSearchParams } from 'expo-router';
import { StyleSheet, Text } from 'react-native';
import { Screen } from '@/components/Screen';
import { TopBar } from '@/components/TopBar';
import { findMenuSection } from '@/lib/menu';
import { colors, fonts, type } from '@/theme';

/** Placeholder for each Menu section. The real screens are built in Phase 6. */
export default function MenuSectionScreen() {
  const { section } = useLocalSearchParams<{ section: string }>();
  const s = findMenuSection(section ?? '');
  return (
    <Screen>
      <TopBar back={{ label: 'Menu' }} right="none" />
      <Text style={[type.title, styles.title]} accessibilityRole="header">
        {s?.title ?? 'Menu'}
      </Text>
      {s?.description ? <Text style={styles.desc}>{s.description}</Text> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: { paddingBottom: 4 },
  desc: {
    fontFamily: fonts.ui400,
    fontSize: 14,
    lineHeight: 20,
    color: colors.mutedStrong,
    paddingBottom: 6,
  },
});
