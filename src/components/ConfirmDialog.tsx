import type { ReactNode } from 'react';
import { Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, fonts, layout } from '@/theme';
import { SecondaryButton, TextButton } from './Buttons';

type Props = {
  visible: boolean;
  title: string;
  text: string;
  confirmLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
  /**
   * An extra, milder choice above the red one (repeating task: "Only today's").
   * With it, Cancel becomes plain text (App-Task-Sheet, third phone).
   */
  extra?: { label: string; onPress: () => void };
  /** Shown before the title (Okido 12: the flat alert Okido). */
  icon?: ReactNode;
};

/** Centred question that asks first (App-Later-Someday: "Delete this project?"). */
export function ConfirmDialog({ visible, title, text, confirmLabel, onConfirm, onCancel, extra, icon }: Props) {
  return (
    <Modal transparent visible={visible} animationType="fade" onRequestClose={onCancel} statusBarTranslucent>
      <View style={styles.dim}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onCancel} accessibilityLabel="Cancel" />
        <View style={[styles.card, Platform.OS === 'web' && styles.webCard]} accessibilityViewIsModal>
          <View style={styles.titleRow}>
            {icon}
            <Text style={styles.title} accessibilityRole="header">
              {title}
            </Text>
          </View>
          <Text style={styles.text}>{text}</Text>
          <View style={styles.buttons}>
            {extra ? <SecondaryButton label={extra.label} onPress={extra.onPress} /> : null}
            <Pressable
              onPress={onConfirm}
              accessibilityRole="button"
              style={({ pressed }) => [styles.danger, pressed && { opacity: 0.8 }]}
            >
              <Text style={styles.dangerText}>{confirmLabel}</Text>
            </Pressable>
            {extra ? (
              <TextButton label="Cancel" onPress={onCancel} />
            ) : (
              <SecondaryButton label="Cancel" onPress={onCancel} />
            )}
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  dim: { flex: 1, backgroundColor: colors.dim, justifyContent: 'center', paddingHorizontal: 28 },
  card: {
    backgroundColor: colors.bg,
    borderRadius: 14,
    paddingTop: 22,
    paddingHorizontal: 20,
    paddingBottom: 16,
    gap: 10,
  },
  // Website: a question box, not a band across a laptop screen.
  webCard: { width: '100%', maxWidth: 400, alignSelf: 'center' },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  title: { flexShrink: 1, fontFamily: fonts.serif500, fontSize: 22, color: colors.ink },
  text: { fontFamily: fonts.ui400, fontSize: 14, lineHeight: 20, color: colors.mutedStrong },
  buttons: { gap: 10, marginTop: 8 },
  danger: {
    minHeight: layout.button,
    borderRadius: layout.radius,
    backgroundColor: colors.delete,
    borderWidth: 1,
    borderColor: colors.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dangerText: { fontFamily: fonts.ui600, fontSize: 15, color: colors.card },
});
