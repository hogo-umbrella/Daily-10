import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { formatTimeInput } from '@/lib/habits';
import { normaliseTime } from '@/lib/reminders';
import { colors, fonts, layout } from '@/theme';
import { PrimaryButton } from './Buttons';
import { Field } from './Field';
import { DoneBar } from './MenuParts';
import { Sheet } from './Sheet';

/** Change a time (reminders): number pad, typed as HH:MM, Done bar above the keyboard. */
export function TimeSheet({
  visible,
  title,
  time,
  onSave,
  onClose,
}: {
  visible: boolean;
  title: string;
  time: string;
  onSave: (time: string) => void;
  onClose: () => void;
}) {
  return (
    <Sheet visible={visible} onClose={onClose} style={styles.sheet} accessibilityLabel={title}>
      {visible ? <Body title={title} time={time} onSave={onSave} onClose={onClose} /> : null}
    </Sheet>
  );
}

function Body({ title, time, onSave, onClose }: { title: string; time: string; onSave: (t: string) => void; onClose: () => void }) {
  const [value, setValue] = useState(time);
  const [focused, setFocused] = useState(true);
  const [problem, setProblem] = useState<string | null>(null);
  const save = () => {
    const t = normaliseTime(value);
    if (!t) {
      setProblem('Write a time between 00:00 and 23:59.');
      return;
    }
    onSave(t);
  };
  return (
    <>
      <View style={styles.head}>
        <Text style={styles.title} accessibilityRole="header">
          {title}
        </Text>
        <Pressable onPress={onClose} accessibilityRole="button" style={styles.side}>
          <Text style={styles.close}>Close</Text>
        </Pressable>
      </View>
      <View style={{ width: 140 }}>
        <Field
          label="Time"
          value={value}
          onChangeText={(t) => {
            setProblem(null);
            setValue((prev) => formatTimeInput(t, prev));
          }}
          keyboardType="number-pad"
          maxLength={5}
          autoFocus
          selectTextOnFocus
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
        />
      </View>
      {problem ? <Text style={styles.problem}>{problem}</Text> : null}
      <PrimaryButton label="Save" onPress={save} />
      {focused ? <DoneBar /> : null}
    </>
  );
}

const styles = StyleSheet.create({
  sheet: { paddingTop: 16, gap: 14 },
  head: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { fontFamily: fonts.serif500, fontSize: 22, color: colors.ink },
  side: { minHeight: layout.touch, justifyContent: 'center' },
  close: { fontFamily: fonts.ui400, fontSize: 14, color: colors.ink },
  problem: { fontFamily: fonts.ui400, fontSize: 14, color: colors.mutedStrong },
});
