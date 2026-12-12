import { useEffect, useState, type ReactNode } from 'react';
import { Animated, KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, layout } from '@/theme';
import { useReducedMotion } from './useReducedMotion';
import { useDialogSheets } from './useWebLayout';

type Props = {
  visible: boolean;
  onClose: () => void;
  children: ReactNode;
  accessibilityLabel?: string;
  /** Extra style for the sheet itself (padding, gap). */
  style?: StyleProp<ViewStyle>;
  /** Something shown on the dimmed area just above the sheet (App-Project-Step: the project name). */
  above?: ReactNode;
  /** Website, 700 wide or more: the width of the centred dialog (default 440). */
  dialogWidth?: number;
};

/** Bottom sheet: slides up, radius 16 on top, dimmed screen behind. Tapping outside closes it. */
export function Sheet({ visible, onClose, children, accessibilityLabel, style, above, dialogWidth = 440 }: Props) {
  // Website on a wide screen: a centred card with the same rows (design DSheet); fades instead of sliding.
  const dialog = useDialogSheets();
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const [mounted, setMounted] = useState(visible);
  const [progress] = useState(() => new Animated.Value(0));

  // Mount as soon as it becomes visible (state update during render is the React-approved way).
  if (visible && !mounted) setMounted(true);

  useEffect(() => {
    const duration = reduced ? 0 : 240;
    Animated.timing(progress, {
      toValue: visible ? 1 : 0,
      duration,
      useNativeDriver: true,
    }).start();
    if (visible) return;
    // Unmount on a timer rather than in the animation callback: a sheet that stays mounted
    // (invisible) would swallow the next tap, e.g. on the Undo bar.
    const t = setTimeout(() => setMounted(false), duration + 20);
    return () => clearTimeout(t);
  }, [visible, reduced, progress]);

  if (!mounted) return null;

  const translateY = progress.interpolate({ inputRange: [0, 1], outputRange: dialog ? [12, 0] : [600, 0] });

  return (
    <Modal transparent visible={mounted} animationType="none" onRequestClose={onClose} statusBarTranslucent>
      <Animated.View style={[StyleSheet.absoluteFill, styles.dim, { opacity: progress }]}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Close"
        />
      </Animated.View>
      <KeyboardAvoidingView
        style={dialog ? styles.center : styles.bottom}
        pointerEvents="box-none"
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        {above ? (
          <Animated.View pointerEvents="none" style={{ opacity: progress, transform: [{ translateY }] }}>
            {above}
          </Animated.View>
        ) : null}
        <Animated.View
          accessibilityViewIsModal
          accessibilityLabel={accessibilityLabel}
          style={[
            styles.sheet,
            { paddingBottom: Math.max(insets.bottom, 20), transform: [{ translateY }] },
            dialog && [styles.dialog, { width: dialogWidth, opacity: progress }],
            style,
          ]}
        >
          {children}
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  dim: { backgroundColor: colors.dim },
  bottom: { flex: 1, justifyContent: 'flex-end' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24 },
  dialog: {
    maxWidth: '100%',
    maxHeight: '100%',
    borderRadius: layout.sheetRadius,
    paddingHorizontal: 24,
    paddingTop: 24,
    paddingBottom: 24,
    shadowColor: 'rgb(37,34,29)',
    shadowOffset: { width: 0, height: 24 },
    shadowOpacity: 0.25,
    shadowRadius: 30,
  },
  sheet: {
    backgroundColor: colors.bg,
    borderTopLeftRadius: layout.sheetRadius,
    borderTopRightRadius: layout.sheetRadius,
    paddingHorizontal: layout.padX,
    paddingTop: 20,
    gap: 12,
  },
});
