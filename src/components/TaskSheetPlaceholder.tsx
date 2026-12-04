import { StyleSheet, Text } from 'react-native';
import { colors, fonts } from '@/theme';
import { SecondaryButton } from './Buttons';
import { Sheet } from './Sheet';

/** Stand-in for the task sheet, which is built in Phase 3 (App-Task-Sheet). */
export function TaskSheetPlaceholder({ name, onClose }: { name: string | null; onClose: () => void }) {
  return (
    <Sheet visible={name != null} onClose={onClose} accessibilityLabel={name ?? undefined}>
      <Text style={styles.name}>{name}</Text>
      <Text style={styles.note}>The task sheet comes in the next build.</Text>
      <SecondaryButton label="Close" onPress={onClose} />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  name: { fontFamily: fonts.ui600, fontSize: 18, color: colors.ink },
  note: { fontFamily: fonts.ui400, fontSize: 15, color: colors.muted },
});
