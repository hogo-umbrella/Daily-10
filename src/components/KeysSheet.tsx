import { StyleSheet, Text, View } from 'react-native';
import { colors, fonts } from '@/theme';
import { Sheet } from './Sheet';

const GROUPS: { title: string; rows: [string, string[]][] }[] = [
  { title: 'Days', rows: [['Previous day', ['←']], ['Next day', ['→']], ['Back to today', ['T']]] },
  { title: 'Going places', rows: [['Today · Later · Progress', ['1', '2', '3']], ['Menu', ['M']], ['This list', ['?']]] },
  {
    title: 'A task line',
    rows: [
      ['Go up or down the card', ['↑', '↓']],
      ['Done / not done (the circle)', ['Space']],
      ['Open the task sheet', ['Enter']],
      ['Move the line up or down', ['Alt ↑', 'Alt ↓']],
      ['Delete (Undo for 5 seconds)', ['⌫']],
    ],
  },
  {
    title: 'Later › Projects',
    rows: [
      ['Point at a to-do', ['↑', '↓']],
      ['Done / not done', ['Space']],
      ['Put it on a day…', ['Enter']],
      ['Move it on the path', ['Alt ↑', 'Alt ↓']],
      ['Add a to-do', ['N']],
      ['Open or fold the back burner', ['B']],
    ],
  },
  {
    title: 'Adding',
    rows: [
      ['Type a new task', ['N']],
      ['Add it (closes the field, like the app)', ['Enter']],
      ['Stop typing', ['Esc']],
      ['Undo, while the bar shows', ['⌘ Z']],
    ],
  },
];

function Kbd({ k }: { k: string }) {
  return (
    <View style={styles.kbd}>
      <Text style={styles.kbdText}>{k}</Text>
    </View>
  );
}

/** Website: every key, opened with ? or "Press ? for keys" (design DKeys). */
export function KeysSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  return (
    <Sheet visible={visible} onClose={onClose} accessibilityLabel="Keys" dialogWidth={760} style={styles.sheet}>
      <View style={styles.head}>
        <Text style={styles.title} accessibilityRole="header">
          Keys
        </Text>
        <View style={styles.closes}>
          <Kbd k="Esc" />
          <Text style={styles.closesText}>closes</Text>
        </View>
      </View>
      <View style={styles.grid}>
        {GROUPS.map((g) => (
          <View key={g.title} style={styles.group}>
            <Text style={styles.groupTitle}>{g.title.toUpperCase()}</Text>
            {g.rows.map(([label, keys]) => (
              <View key={label} style={styles.row}>
                <Text style={styles.label}>{label}</Text>
                <View style={styles.keys}>
                  {keys.map((k) => (
                    <Kbd key={k} k={k} />
                  ))}
                </View>
              </View>
            ))}
          </View>
        ))}
      </View>
      <Text style={styles.foot}>
        Every key does something the iPhone app already does: a swipe, a tap or a row in the task sheet. Keys only
        work when you are not typing in a field. Nothing needs a key: the mouse can do it all.
      </Text>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  sheet: { paddingHorizontal: 32, paddingTop: 28, gap: 16 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { fontFamily: fonts.serif500, fontSize: 26, color: colors.ink },
  closes: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  closesText: { fontFamily: fonts.ui400, fontSize: 13, color: colors.mutedStrong },
  grid: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 40, rowGap: 20 },
  group: { flexBasis: 300, flexGrow: 1, gap: 8 },
  groupTitle: { fontFamily: fonts.ui600, fontSize: 11, letterSpacing: 1.5, color: colors.mutedStrong },
  row: { minHeight: 28, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  label: { flexShrink: 1, fontFamily: fonts.ui400, fontSize: 15, color: colors.ink },
  keys: { flexDirection: 'row', gap: 4 },
  kbd: {
    minWidth: 26,
    height: 26,
    paddingHorizontal: 6,
    borderWidth: 1,
    borderColor: colors.fieldBorder,
    borderBottomWidth: 2,
    borderRadius: 5,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.card,
  },
  kbdText: { fontFamily: fonts.ui500, fontSize: 13, color: colors.ink },
  foot: {
    borderTopWidth: 1,
    borderTopColor: colors.hairline,
    paddingTop: 16,
    fontFamily: fonts.ui400,
    fontSize: 13,
    lineHeight: 20,
    color: colors.mutedStrong,
  },
});
