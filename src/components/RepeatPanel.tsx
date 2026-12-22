import { useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { addDays, fromDateKey, toDateKey } from '@/lib/dates';
import {
  daysInMonth,
  describeRule,
  formatLongDate,
  matchReadyChoice,
  monthOptions,
  MONTH_NAMES,
  ordinal,
  readyChoices,
  ruleForUnit,
  WEEKDAY_NAMES,
  WEEKDAY_TOGGLES,
  type ReadyKey,
  type RepeatPattern,
} from '@/lib/repeat';
import type { RepeatUnit } from '@/lib/types';
import { colors, fonts, layout } from '@/theme';

type Props = {
  /** The day the task is on (today for a task in Later): the ready choices are worked out from it. */
  day: string;
  /** The task's current rule, or null when it does not repeat. */
  rule: RepeatPattern | null;
  /** "‹ Back": return to the task sheet without change. */
  onBack: () => void;
  /** "Done": save (null = does not repeat). */
  onDone: (rule: RepeatPattern | null) => void;
};

type Level = 'ready' | 'custom' | 'pickDayOfMonth' | 'pickYearDate' | 'pickEndDate';

/**
 * The Repeat sheet (App-Repeat), shown inside the task sheet. Level 1: seven ready choices
 * worked out from the day, and Custom…. Level 2, Custom: the sentence, Every, On, Ends.
 */
export function RepeatPanel({ day, rule, onBack, onDone }: Props) {
  const { height } = useWindowDimensions();
  const choices = readyChoices(day);
  const [level, setLevel] = useState<Level>('ready');
  const [selected, setSelected] = useState<ReadyKey | 'custom'>(() => matchReadyChoice(rule, day));
  const [draft, setDraft] = useState<RepeatPattern>(() => rule ?? ruleForUnit('week', day));

  const openCustom = () => {
    const c = choices.find((x) => x.key === selected);
    setDraft(rule && selected === 'custom' ? rule : (c?.rule ?? rule ?? ruleForUnit('week', day)));
    setLevel('custom');
  };

  const doneReady = () => {
    if (selected === 'custom') {
      onDone(rule);
      return;
    }
    const c = choices.find((x) => x.key === selected);
    onDone(c?.rule ? { ...c.rule, start_date: day } : null);
  };

  if (level === 'ready') {
    return (
      <View style={styles.panel}>
        <Header left="‹ Back" title="Repeat" onLeft={onBack} onDone={doneReady} leftLabel="Back" />
        <View>
          {choices.map((c) => (
            <Radio key={c.key} label={c.label} on={selected === c.key} onPress={() => setSelected(c.key)} />
          ))}
          <Pressable
            onPress={openCustom}
            accessibilityRole="button"
            accessibilityLabel={selected === 'custom' && rule ? `Custom, ${describeRule(rule)}` : 'Custom'}
            accessibilityState={{ selected: selected === 'custom' }}
            style={({ pressed }) => [styles.customRow, pressed && styles.pressed]}
          >
            <Text style={[styles.rowText, selected === 'custom' && styles.bold]}>Custom…</Text>
            <Text style={styles.chevron}>›</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  if (level === 'pickDayOfMonth') {
    return (
      <View style={styles.panel}>
        <Header left="‹ Custom" title="Another date" onLeft={() => setLevel('custom')} leftLabel="Back to Custom" />
        <NumberGrid
          count={31}
          selected={draft.month_mode === 'day_of_month' ? draft.day_of_month : null}
          label={(n) => String(n)}
          a11y={(n) => `The ${ordinal(n)}`}
          onPick={(n) => {
            setDraft({ ...draft, month_mode: 'day_of_month', day_of_month: n, nth: null, weekday: null });
            setLevel('custom');
          }}
        />
        <Text style={styles.note}>A month without this date uses its last day.</Text>
      </View>
    );
  }

  if (level === 'pickYearDate' || level === 'pickEndDate') {
    const isEnd = level === 'pickEndDate';
    const [y] = day.split('-').map(Number);
    const current = isEnd
      ? (draft.end_date ?? defaultEndDate(day))
      : `${y}-${String(draft.month ?? 1).padStart(2, '0')}-${String(Math.min(draft.day_of_month ?? 1, daysInMonth(y, draft.month ?? 1))).padStart(2, '0')}`;
    return (
      <View style={styles.panel}>
        <Header
          left="‹ Custom"
          title={isEnd ? 'Ends on' : 'Another date'}
          onLeft={() => setLevel('custom')}
          leftLabel="Back to Custom"
        />
        <MonthCalendar
          value={current}
          minDate={isEnd ? day : undefined}
          onPick={(k) => {
            const [, m, d] = k.split('-').map(Number);
            setDraft(isEnd ? { ...draft, ends_type: 'on_date', end_date: k } : { ...draft, month: m, day_of_month: d });
            setLevel('custom');
          }}
        />
      </View>
    );
  }

  // ----- level 2: Custom -----
  const iv = Math.max(1, draft.interval);
  const setUnit = (unit: RepeatUnit) => {
    if (unit === draft.unit) return;
    const base = ruleForUnit(unit, day);
    setDraft({ ...base, interval: draft.interval, ends_type: draft.ends_type, end_date: draft.end_date, count: draft.count });
  };
  const mo = monthOptions(day);
  const [, dayMonth, dayDate] = day.split('-').map(Number);
  const monthMode = draft.month_mode ?? 'day_of_month';
  const isOwnDate = monthMode === 'day_of_month' && draft.day_of_month === mo.dayOfMonth;
  const isOwnNth = monthMode === 'nth_weekday' && draft.nth === mo.nth && draft.weekday === mo.weekday;
  const isYearOwn = draft.month === dayMonth && draft.day_of_month === dayDate;

  return (
    <View style={styles.panel}>
      <Header left="‹ Repeat" title="Custom" onLeft={() => setLevel('ready')} onDone={() => onDone({ ...draft, start_date: day })} leftLabel="Back to Repeat" />
      <ScrollView style={{ maxHeight: height * 0.72 }} contentContainerStyle={styles.customBody} keyboardShouldPersistTaps="handled">
        <Text style={styles.summary} accessibilityLiveRegion="polite">
          {describeRule(draft)}
        </Text>

        <Section label="Every">
          <View style={styles.everyCol}>
            <Stepper
              value={iv}
              onChange={(n) => setDraft({ ...draft, interval: n })}
              min={1}
              label="Every"
            />
            <View style={styles.units}>
              {(['day', 'week', 'month', 'year'] as RepeatUnit[]).map((u) => (
                <Chip key={u} label={iv > 1 ? `${u}s` : u} on={draft.unit === u} onPress={() => setUnit(u)} />
              ))}
            </View>
          </View>
        </Section>

        {draft.unit === 'week' ? (
          <Section label="On">
            <View style={styles.weekdays}>
              {WEEKDAY_TOGGLES.map((t, i) => {
                const wd = i + 1;
                const on = draft.weekdays.includes(wd);
                return (
                  <Pressable
                    key={t}
                    onPress={() => {
                      // At least one day stays on.
                      if (on && draft.weekdays.length === 1) return;
                      const next = on ? draft.weekdays.filter((w) => w !== wd) : [...draft.weekdays, wd].sort();
                      setDraft({ ...draft, weekdays: next });
                    }}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: on }}
                    accessibilityLabel={WEEKDAY_NAMES[i]}
                    style={[styles.dayToggle, on && styles.on]}
                  >
                    <Text style={[styles.chipText, on && styles.onText]}>{t}</Text>
                  </Pressable>
                );
              })}
            </View>
          </Section>
        ) : null}

        {draft.unit === 'month' ? (
          <Section label="On">
            <Radio
              label={`The ${ordinal(mo.dayOfMonth)}`}
              on={isOwnDate}
              onPress={() => setDraft({ ...draft, month_mode: 'day_of_month', day_of_month: mo.dayOfMonth, nth: null, weekday: null })}
            />
            <Radio
              label={mo.nthLabel}
              on={isOwnNth}
              onPress={() => setDraft({ ...draft, month_mode: 'nth_weekday', day_of_month: null, nth: mo.nth, weekday: mo.weekday })}
            />
            <Radio
              label="The last day of the month"
              on={monthMode === 'last_day'}
              onPress={() => setDraft({ ...draft, month_mode: 'last_day', day_of_month: null, nth: null, weekday: null })}
            />
            <Radio
              label="Another date"
              on={!isOwnDate && !isOwnNth && monthMode !== 'last_day'}
              value={
                monthMode === 'day_of_month' && !isOwnDate
                  ? `the ${ordinal(draft.day_of_month ?? 1)}`
                  : monthMode === 'nth_weekday' && !isOwnNth
                    ? describeRule({ ...draft, interval: 1, ends_type: 'never' }).replace('Every month on ', '')
                    : undefined
              }
              chevron
              onPress={() => setLevel('pickDayOfMonth')}
            />
          </Section>
        ) : null}

        {draft.unit === 'year' ? (
          <Section label="On">
            <Radio
              label={`${dayDate} ${MONTH_NAMES[dayMonth - 1]}`}
              on={isYearOwn}
              onPress={() => setDraft({ ...draft, month: dayMonth, day_of_month: dayDate })}
            />
            <Radio
              label="Another date"
              on={!isYearOwn}
              value={!isYearOwn ? `${draft.day_of_month} ${MONTH_NAMES[(draft.month ?? 1) - 1]}` : undefined}
              chevron
              onPress={() => setLevel('pickYearDate')}
            />
          </Section>
        ) : null}

        <Section label="Ends">
          <Radio label="Never" on={draft.ends_type === 'never'} onPress={() => setDraft({ ...draft, ends_type: 'never' })} />
          <Radio
            label="On a date"
            on={draft.ends_type === 'on_date'}
            value={draft.ends_type === 'on_date' && draft.end_date ? formatLongDate(draft.end_date) : undefined}
            chevron={draft.ends_type === 'on_date'}
            onPress={() => {
              if (draft.ends_type === 'on_date') setLevel('pickEndDate');
              else setDraft({ ...draft, ends_type: 'on_date', end_date: draft.end_date ?? defaultEndDate(day) });
            }}
          />
          {draft.ends_type === 'after_count' ? (
            <View style={styles.radioRow}>
              <RadioDot on />
              <Text style={[styles.rowText, styles.bold, { flex: 1 }]}>After</Text>
              <Stepper
                value={draft.count ?? 10}
                min={1}
                onChange={(n) => setDraft({ ...draft, count: n })}
                label="Number of times"
              />
              <Text style={styles.rowText}>times</Text>
            </View>
          ) : (
            <Radio
              label="After a number of times"
              on={false}
              onPress={() => setDraft({ ...draft, ends_type: 'after_count', count: draft.count ?? 10 })}
            />
          )}
        </Section>
      </ScrollView>
    </View>
  );
}

/** Default end date when "On a date" is chosen: the same date a year later. */
function defaultEndDate(day: string): string {
  const d = fromDateKey(day);
  d.setFullYear(d.getFullYear() + 1);
  return toDateKey(d);
}

export function Header({
  left,
  leftLabel,
  title,
  onLeft,
  onDone,
}: {
  left: string;
  leftLabel: string;
  title: string;
  onLeft: () => void;
  onDone?: () => void;
}) {
  return (
    <View style={styles.header}>
      <Pressable onPress={onLeft} accessibilityRole="button" accessibilityLabel={leftLabel} hitSlop={8} style={styles.headerSide}>
        <Text style={styles.headerLeft}>{left}</Text>
      </Pressable>
      <Text style={styles.headerTitle} accessibilityRole="header">
        {title}
      </Text>
      <View style={[styles.headerSide, { alignItems: 'flex-end' }]}>
        {onDone ? (
          <Pressable onPress={onDone} accessibilityRole="button" accessibilityLabel="Done" hitSlop={8} style={styles.headerSideInner}>
            <Text style={styles.headerDone}>Done</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

function Section({ label, children }: { label: string; children: ReactNode }) {
  return (
    <View>
      <Text style={styles.sectionLabel}>{label}</Text>
      {children}
    </View>
  );
}

function RadioDot({ on }: { on: boolean }) {
  return <View style={[styles.radio, on && styles.radioOn]}>{on ? <View style={styles.radioInner} /> : null}</View>;
}

function Radio({
  label,
  on,
  onPress,
  value,
  chevron,
}: {
  label: string;
  on: boolean;
  onPress: () => void;
  value?: string;
  chevron?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ checked: on }}
      accessibilityLabel={value ? `${label}, ${value}` : label}
      style={({ pressed }) => [styles.radioRow, pressed && styles.pressed]}
    >
      <RadioDot on={on} />
      <Text style={[styles.rowText, { flex: 1 }, on && styles.bold]}>{label}</Text>
      {value || chevron ? (
        <View style={styles.valueWrap}>
          {value ? <Text style={styles.valueText}>{value}</Text> : null}
          {chevron ? <Text style={styles.chevron}>›</Text> : null}
        </View>
      ) : null}
    </Pressable>
  );
}

function Stepper({ value, onChange, min, label }: { value: number; onChange: (n: number) => void; min: number; label: string }) {
  return (
    <View style={styles.stepper} accessibilityLabel={`${label} ${value}`}>
      <Pressable
        onPress={() => onChange(Math.max(min, value - 1))}
        accessibilityRole="button"
        accessibilityLabel={`${label}: fewer`}
        style={({ pressed }) => [styles.stepBtn, pressed && styles.pressed]}
      >
        <Text style={styles.stepSign}>−</Text>
      </Pressable>
      <Text style={styles.stepValue}>{value}</Text>
      <Pressable
        onPress={() => onChange(Math.min(99, value + 1))}
        accessibilityRole="button"
        accessibilityLabel={`${label}: more`}
        style={({ pressed }) => [styles.stepBtn, pressed && styles.pressed]}
      >
        <Text style={styles.stepSign}>+</Text>
      </Pressable>
    </View>
  );
}

function Chip({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ checked: on }}
      accessibilityLabel={label}
      style={[styles.chip, on && styles.on]}
    >
      <Text style={[styles.chipText, on && styles.onText]}>{label}</Text>
    </Pressable>
  );
}

function NumberGrid({
  count,
  selected,
  label,
  a11y,
  onPick,
}: {
  count: number;
  selected: number | null;
  label: (n: number) => string;
  a11y: (n: number) => string;
  onPick: (n: number) => void;
}) {
  return (
    <View style={styles.grid}>
      {Array.from({ length: count }, (_, i) => i + 1).map((n) => {
        const on = n === selected;
        return (
          <Pressable
            key={n}
            onPress={() => onPick(n)}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            accessibilityLabel={a11y(n)}
            style={[styles.gridCell, on && styles.on]}
          >
            <Text style={[styles.chipText, on && styles.onText]}>{label(n)}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** A plain month calendar (Monday first) with ‹ › to change the month. */
function MonthCalendar({ value, minDate, onPick }: { value: string; minDate?: string; onPick: (k: string) => void }) {
  const [vy, vm] = value.split('-').map(Number);
  const [ym, setYm] = useState<[number, number]>([vy, vm]);
  const [y, m] = ym;
  const first = `${y}-${String(m).padStart(2, '0')}-01`;
  const lead = (fromDateKey(first).getDay() + 6) % 7;
  const len = daysInMonth(y, m);
  const shift = (n: number) => {
    const mm = m - 1 + n;
    setYm([y + Math.floor(mm / 12), ((mm % 12) + 12) % 12 + 1]);
  };
  return (
    <View>
      <View style={styles.calHead}>
        <Pressable onPress={() => shift(-1)} accessibilityRole="button" accessibilityLabel="Previous month" style={styles.stepBtn}>
          <Text style={styles.stepSign}>‹</Text>
        </Pressable>
        <Text style={styles.calTitle}>
          {MONTH_NAMES[m - 1]} {y}
        </Text>
        <Pressable onPress={() => shift(1)} accessibilityRole="button" accessibilityLabel="Next month" style={styles.stepBtn}>
          <Text style={styles.stepSign}>›</Text>
        </Pressable>
      </View>
      <View style={styles.grid}>
        {WEEKDAY_TOGGLES.map((t) => (
          <View key={t} style={styles.calCell}>
            <Text style={styles.calWeekday}>{t}</Text>
          </View>
        ))}
        {Array.from({ length: lead }, (_, i) => (
          <View key={`l${i}`} style={styles.calCell} />
        ))}
        {Array.from({ length: len }, (_, i) => {
          const k = addDays(first, i);
          const on = k === value;
          const disabled = !!minDate && k < minDate;
          return (
            <Pressable
              key={k}
              disabled={disabled}
              onPress={() => onPick(k)}
              accessibilityRole="button"
              accessibilityState={{ selected: on, disabled }}
              accessibilityLabel={formatLongDate(k)}
              style={[styles.calCell, on && styles.calOn]}
            >
              <Text style={[styles.chipText, on && styles.onText, disabled && { color: colors.emptyRing }]}>{i + 1}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { gap: 16 },
  header: { minHeight: layout.touch, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  headerSide: { minWidth: 70, minHeight: layout.touch, justifyContent: 'center' },
  headerSideInner: { minHeight: layout.touch, justifyContent: 'center' },
  headerLeft: { fontFamily: fonts.ui500, fontSize: 14, color: colors.ink },
  headerTitle: { fontFamily: fonts.ui600, fontSize: 15, color: colors.ink },
  headerDone: { fontFamily: fonts.ui600, fontSize: 15, color: colors.ink, textAlign: 'right' },
  radioRow: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 48 },
  radio: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1.5,
    borderColor: colors.muted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioOn: { borderColor: colors.green },
  radioInner: { width: 11, height: 11, borderRadius: 5.5, backgroundColor: colors.green },
  rowText: { fontFamily: fonts.ui400, fontSize: 16, color: colors.ink },
  bold: { fontFamily: fonts.ui600 },
  customRow: {
    minHeight: 48,
    paddingLeft: 36,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  chevron: { fontFamily: fonts.ui400, fontSize: 18, color: colors.ink },
  valueWrap: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  valueText: { fontFamily: fonts.ui400, fontSize: 14, color: colors.ink },
  customBody: { gap: 16, paddingBottom: 8 },
  summary: { fontFamily: fonts.serif400, fontSize: 22, lineHeight: 27.5, color: colors.ink },
  sectionLabel: { fontFamily: fonts.ui600, fontSize: 13, color: colors.mutedStrong, paddingBottom: 6 },
  everyCol: { gap: 10 },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  stepBtn: {
    width: 44,
    height: 44,
    borderWidth: 1,
    borderColor: colors.ink,
    borderRadius: layout.radius,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepSign: { fontFamily: fonts.ui400, fontSize: 20, color: colors.ink },
  stepValue: { minWidth: 28, textAlign: 'center', fontFamily: fonts.ui600, fontSize: 18, color: colors.ink },
  units: { flexDirection: 'row', gap: 6 },
  chip: {
    flex: 1,
    height: 44,
    borderWidth: 1,
    borderColor: colors.ink,
    borderRadius: layout.radius,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipText: { fontFamily: fonts.ui400, fontSize: 14, color: colors.ink },
  on: { backgroundColor: colors.green, borderColor: colors.green },
  onText: { fontFamily: fonts.ui600, color: '#FFFFFF' },
  weekdays: { flexDirection: 'row', justifyContent: 'space-between' },
  dayToggle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 6 },
  gridCell: {
    width: '14.28%',
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
  note: { fontFamily: fonts.ui400, fontSize: 13, color: colors.mutedStrong },
  calHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  calTitle: { fontFamily: fonts.ui600, fontSize: 15, color: colors.ink },
  calCell: { width: '14.28%', height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 22 },
  calWeekday: { fontFamily: fonts.ui600, fontSize: 12, color: colors.mutedStrong },
  calOn: { backgroundColor: colors.green },
  pressed: { opacity: 0.6 },
});
