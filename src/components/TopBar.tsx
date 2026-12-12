import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, fonts, layout, type } from '@/theme';
import { useWebLayout } from './useWebLayout';

type Props = {
  /** Screen title (Newsreader 24) on the left. */
  title?: string;
  /** Back label instead of a title, e.g. "Menu" shows "‹ Menu". */
  back?: { label: string; onPress?: () => void; chevron?: boolean };
  /** Right side: Menu (default), Close, or nothing. */
  right?: 'menu' | 'close' | 'none';
  onPressTitle?: () => void;
  /** Website: buttons right after the title (Today: ‹ › and Today). */
  titleExtra?: ReactNode;
};

/** Back, or Today when there is nothing to go back to (a page opened straight from its address). */
function goBack() {
  if (router.canGoBack()) router.back();
  else router.replace('/today');
}

/** Top bar, 44 high: title or Back on the left, Menu on the right. */
export function TopBar({ title, back, right: rightProp = 'menu', onPressTitle, titleExtra }: Props) {
  // Website on a tablet or laptop: the sidebar has Menu, and the Menu is a page, not a cover.
  const right = useWebLayout() === 'phone' ? rightProp : 'none';
  return (
    <View style={styles.bar}>
      {back ? (
        <Pressable
          onPress={back.onPress ?? goBack}
          accessibilityRole="button"
          accessibilityLabel={back.chevron === false ? back.label : `Back to ${back.label}`}
          style={styles.side}
        >
          <Text style={styles.link}>
            {back.chevron === false ? back.label : `‹ ${back.label}`}
          </Text>
        </Pressable>
      ) : (
        <Pressable
          disabled={!onPressTitle}
          onPress={onPressTitle}
          accessibilityRole="header"
          style={styles.titleWrap}
        >
          <Text style={type.title} numberOfLines={1}>
            {title}
          </Text>
        </Pressable>
      )}
      {titleExtra ? <View style={styles.extra}>{titleExtra}</View> : null}
      {right === 'menu' ? (
        <Pressable
          onPress={() => router.push('/menu')}
          accessibilityRole="button"
          accessibilityLabel="Menu"
          hitSlop={{ left: 12, right: 12 }}
          style={styles.side}
        >
          <Text style={styles.link}>Menu</Text>
        </Pressable>
      ) : right === 'close' ? (
        <Pressable
          onPress={goBack}
          accessibilityRole="button"
          accessibilityLabel="Close menu"
          hitSlop={{ left: 12, right: 12 }}
          style={styles.side}
        >
          <Text style={[styles.link, { fontFamily: fonts.ui600 }]}>Close</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    minHeight: layout.topBar,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  titleWrap: { flexShrink: 1, minHeight: layout.touch, justifyContent: 'center' },
  side: { minHeight: layout.touch, justifyContent: 'center' },
  extra: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 4, marginHorizontal: 16 },
  link: { fontFamily: fonts.ui500, fontSize: 14, color: colors.ink },
});
