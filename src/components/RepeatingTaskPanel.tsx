import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Field } from '@/components/Field';
import { MenuRow } from '@/components/MenuParts';
import { Header, RepeatPanel } from '@/components/RepeatPanel';
import type { RepeatingItem } from '@/data/menuRepo';
import { describeRule, type RepeatPattern } from '@/lib/repeat';
import { colors, fonts } from '@/theme';

type Props = {
  item: RepeatingItem;
  today: string;
  onCancel: () => void;
  /** The rhythm: undefined = not changed, null = does not repeat. */
  onDone: (name: string, pattern: RepeatPattern | null | undefined) => void;
};

/**
 * One repeating task, opened from the list: its full name (tap to change it) and how often it
 * comes back. Done saves both, Cancel saves nothing; an empty name keeps the old one.
 */
export function RepeatingTaskPanel({ item, today, onCancel, onDone }: Props) {
  const [name, setName] = useState(item.text);
  const [pattern, setPattern] = useState<RepeatPattern | null | undefined>(undefined);
  const [choosing, setChoosing] = useState(false);
  const shown = pattern === undefined ? item.rule : pattern;

  if (choosing) {
    return (
      <RepeatPanel
        day={today}
        rule={shown}
        onBack={() => setChoosing(false)}
        onDone={(p) => {
          setPattern(p);
          setChoosing(false);
        }}
      />
    );
  }
  return (
    <View style={styles.panel}>
      <Header left="Cancel" leftLabel="Cancel" title="Repeating task" onLeft={onCancel} onDone={() => onDone(name, pattern)} />
      <Field
        label="Task"
        value={name}
        onChangeText={(t) => setName(t.replace(/\n/g, ' '))}
        multiline
        numberOfLines={3}
        returnKeyType="done"
        submitBehavior="blurAndSubmit"
        style={styles.name}
      />
      <View>
        <MenuRow title="Repeat…" value={shown ? describeRule(shown) : 'Does not repeat'} onPress={() => setChoosing(true)} />
        <Text style={styles.note}>Changes start today. Earlier days stay as they were.</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { gap: 14 },
  // Room for three lines, so a long name can be read whole.
  name: { minHeight: 88, paddingTop: 11, paddingBottom: 11, lineHeight: 22, textAlignVertical: 'top' },
  note: { fontFamily: fonts.ui400, fontSize: 14, lineHeight: 20, color: colors.mutedStrong, paddingTop: 4 },
});
