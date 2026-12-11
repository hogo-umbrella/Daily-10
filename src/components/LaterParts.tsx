import { StyleSheet, Text, View } from 'react-native';
import { colors, fonts, LATER_SPACING } from '@/theme';
import type { RowAction } from './LaterRow';

export const LATER_BORDER = {
  next: 'rgba(60,40,20,0.14)',
  someday: 'rgba(60,40,20,0.16)',
  project: 'rgba(60,70,50,0.16)',
};

// Swipe buttons (App-Later-Next, App-Later-Someday).
export const TO_TODAY: RowAction = { key: 'today', label: 'To today', width: 104, background: colors.green, color: '#FFFFFF' };
export const TO_SOMEDAY: RowAction = { key: 'someday', label: 'Someday', width: 96, background: colors.someday, color: colors.ink };
export const DELETE: RowAction = { key: 'delete', label: 'Delete', width: 88, background: colors.delete, color: '#FFFFFF' };
export const TO_NEXT: RowAction = { key: 'next', label: 'To Next', width: 104, background: colors.next, color: colors.ink };
export const TO_PROJECT: RowAction = { key: 'project', label: 'Project', width: 88, background: colors.project, color: colors.ink };
export const DELETE_WIDE: RowAction = { ...DELETE, width: 96 };

export function Empty({ title, text }: { title: string; text: string }) {
  return (
    <View style={styles.empty}>
      <Text style={styles.emptyTitle}>{title}</Text>
      <Text style={styles.emptyText}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  empty: { gap: LATER_SPACING.emptyHeadingToBody },
  emptyTitle: { fontFamily: fonts.serif400, fontSize: 20, color: colors.ink },
  emptyText: { fontFamily: fonts.ui400, fontSize: 14, lineHeight: 20, color: colors.mutedStrong },
});
