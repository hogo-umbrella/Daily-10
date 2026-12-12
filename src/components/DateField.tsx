import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { formatDayMonth } from '@/lib/dates';
import { colors, fonts, layout } from '@/theme';
import { MonthGrid } from './MonthGrid';

const DATE_KEY = /^\d{4}-\d{2}-\d{2}$/;

type Props = {
  label: string;
  /** A date key (YYYY-MM-DD), or null. Older free text ("July") shows as typed until a day is picked. */
  value: string | null;
  today: string;
  onChange: (value: string | null) => void;
};

/**
 * A date field (owner, 12 Dec 2026: "Done by" is picked from a calendar, not typed).
 * Tap the field to open a month calendar under it; tap a day to pick it; Clear removes it.
 */
export function DateField({ label, value, today, onChange }: Props) {
  const [open, setOpen] = useState(false);
  const isKey = !!value && DATE_KEY.test(value);
  const shown = !value ? 'Pick a date' : isKey ? formatDayMonth(value) : value;
  return (
    <View style={styles.wrap}>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.row}>
        <Pressable
          onPress={() => setOpen(!open)}
          accessibilityRole="button"
          accessibilityLabel={`${label}: ${shown}`}
          accessibilityState={{ expanded: open }}
          style={[styles.box, open && styles.focused]}
        >
          <Text style={[styles.value, !value && styles.placeholder]}>{shown}</Text>
        </Pressable>
        {value ? (
          <Pressable
            onPress={() => {
              onChange(null);
              setOpen(false);
            }}
            accessibilityRole="button"
            accessibilityLabel={`Clear ${label}`}
            hitSlop={8}
            style={styles.clear}
          >
            <Text style={styles.clearText}>Clear</Text>
          </Pressable>
        ) : null}
      </View>
      {open ? (
        <MonthGrid
          start={isKey ? value : today}
          minMonth={today.slice(0, 7)}
          today={today}
          selected={isKey ? value : null}
          canPick={(d) => d >= today}
          onPick={(d) => {
            onChange(d);
            setOpen(false);
          }}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 6 },
  label: { fontFamily: fonts.ui500, fontSize: 13, color: colors.mutedStrong },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  box: {
    flex: 1,
    minHeight: layout.field,
    justifyContent: 'center',
    borderRadius: layout.radius,
    borderWidth: 1,
    borderColor: colors.fieldBorder,
    backgroundColor: colors.card,
    paddingHorizontal: 13,
  },
  focused: { borderWidth: 2, borderColor: colors.green, paddingHorizontal: 12 },
  value: { fontFamily: fonts.ui400, fontSize: 16, color: colors.ink },
  placeholder: { color: colors.placeholder },
  clear: { minHeight: layout.touch, justifyContent: 'center' },
  clearText: { fontFamily: fonts.ui500, fontSize: 14, color: colors.ink },
});
