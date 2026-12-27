import { useRef, useState, type ComponentRef } from "react";
import {
  Keyboard,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  type TextInput,
} from "react-native";
import {
  choiceLineText,
  choiceOptionLabel,
  tidyChoiceTime,
  usualTimes,
} from "@/lib/habits";
import type { HabitChoice } from "@/lib/types";
import { colors, fonts, layout } from "@/theme";
import { PrimaryButton, TextButton } from "./Buttons";
import { Field } from "./Field";
import { Sheet } from "./Sheet";

type Props = {
  visible: boolean;
  habitName: string;
  choices: HabitChoice[];
  onClose: () => void;
  /** Add: the chosen text goes on the line ("Padel 18:00"). */
  onPick: (lineText: string) => void;
  onNotToday: () => void;
  /** "Just write "Sport"": keeps the plain name. */
  onJustWrite: () => void;
};

const NOT_TODAY = -1;
const OWN = -2;

/**
 * "What will it be today?" (Flow-07c-Task, App-Typing first phone): the habit's choices,
 * Not today, and typing your own What + Time (how long, or when) with usual times as chips.
 */
export function ChooseSheet({
  visible,
  habitName,
  choices,
  onClose,
  onPick,
  onNotToday,
  onJustWrite,
}: Props) {
  const [selected, setSelected] = useState(0);
  const [own, setOwn] = useState(false);
  const [what, setWhat] = useState("");
  const [time, setTime] = useState("");
  const [timeFocused, setTimeFocused] = useState(false);
  const timeRef = useRef<ComponentRef<typeof TextInput>>(null);
  const chips = usualTimes(choices);

  // Reset each time the sheet opens (state update during render, React-approved).
  const [wasVisible, setWasVisible] = useState(visible);
  if (visible !== wasVisible) {
    setWasVisible(visible);
    if (visible) {
      setSelected(choices.length > 0 ? 0 : NOT_TODAY);
      setOwn(false);
      setWhat("");
      setTime("");
    }
  }

  const add = () => {
    if (own) {
      if (!what.trim()) return;
      Keyboard.dismiss();
      onPick(choiceLineText(what, tidyChoiceTime(time)));
      return;
    }
    if (selected === NOT_TODAY) onNotToday();
    else if (selected === OWN) setOwn(true);
    else if (choices[selected])
      onPick(choiceLineText(choices[selected].text, choices[selected].time));
  };

  const options: { key: number; label: string }[] = [
    ...choices.map((c, i) => ({
      key: i,
      label: choiceOptionLabel(c.text, c.time),
    })),
    { key: NOT_TODAY, label: "Not today" },
    { key: OWN, label: "Type your own…" },
  ];

  const chipRow = (
    <View style={styles.chipBar}>
      <View style={styles.chips}>
        {chips.map((c) => (
          <Pressable
            key={c}
            onPress={() => setTime(c)}
            hitSlop={{ top: 6, bottom: 6 }}
            style={styles.chip}
            accessibilityRole="button"
            accessibilityLabel={`Time ${c}`}
          >
            <Text style={styles.chipText}>{c}</Text>
          </Pressable>
        ))}
      </View>
      <Pressable
        onPress={() => Keyboard.dismiss()}
        style={styles.done}
        accessibilityRole="button"
      >
        <Text style={styles.doneText}>Done</Text>
      </Pressable>
    </View>
  );

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      accessibilityLabel="What will it be today?"
    >
      <Text style={styles.title} accessibilityRole="header">
        What will it be today?
      </Text>
      {own ? (
        <View style={styles.ownRow}>
          <View style={{ flex: 3 }}>
            <Field
              label="What"
              defaultValue=""
              onChangeText={setWhat}
              autoFocus
              returnKeyType="next"
              submitBehavior="submit"
              onSubmitEditing={() => timeRef.current?.focus()}
            />
          </View>
          <View style={{ flex: 2 }}>
            <Field
              label="Time"
              inputRef={timeRef}
              value={time}
              onChangeText={setTime}
              placeholder="60 or 18:30"
              // Digits first, but with a colon and letters within reach ("18:30", "1 hour").
              keyboardType={Platform.OS === "ios" ? "numbers-and-punctuation" : "default"}
              autoCapitalize="none"
              returnKeyType="done"
              onSubmitEditing={add}
              onFocus={() => setTimeFocused(true)}
              onBlur={() => {
                setTimeFocused(false);
                setTime(tidyChoiceTime);
              }}
              maxLength={12}
            />
          </View>
        </View>
      ) : (
        <View accessibilityRole="radiogroup">
          {options.map((o) => {
            const on = selected === o.key;
            return (
              <Pressable
                key={o.key}
                onPress={() =>
                  o.key === OWN ? setOwn(true) : setSelected(o.key)
                }
                accessibilityRole="radio"
                accessibilityState={{ selected: on }}
                style={[styles.option, on && styles.optionOn]}
              >
                <View style={[styles.radio, on && styles.radioOn]} />
                <Text style={styles.optionText}>{o.label}</Text>
              </Pressable>
            );
          })}
        </View>
      )}

      <View style={styles.actions}>
        <PrimaryButton label="Add" onPress={add} />
        <TextButton label={`Just write "${habitName}"`} onPress={onJustWrite} />
      </View>
      {/* Above the keyboard: the usual times as chips, and Done (App-Typing). */}
      {own && timeFocused ? chipRow : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  title: {
    fontFamily: fonts.serif500,
    fontSize: 24,
    lineHeight: 29,
    color: colors.ink,
  },
  option: {
    minHeight: 52,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 12,
    borderTopWidth: 1,
    borderTopColor: colors.hairline,
  },
  optionOn: { backgroundColor: colors.greenTint },
  radio: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 1.5,
    borderColor: colors.muted,
  },
  radioOn: { borderWidth: 6, borderColor: colors.green },
  optionText: {
    flex: 1,
    fontFamily: fonts.ui600,
    fontSize: 16,
    color: colors.ink,
  },
  ownRow: { flexDirection: "row", gap: 10 },
  actions: { gap: 2 },
  chipBar: {
    minHeight: 44,
    marginHorizontal: -layout.padX,
    marginBottom: -20,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingLeft: 14,
    paddingRight: 6,
    backgroundColor: colors.keyboardBar,
    borderTopWidth: 1,
    borderTopColor: "#C9C2B4",
  },
  chips: { flexDirection: "row", gap: 8 },
  chip: {
    minHeight: 32,
    paddingHorizontal: 12,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.ink,
    justifyContent: "center",
  },
  chipText: { fontFamily: fonts.ui400, fontSize: 13, color: colors.ink },
  done: {
    minHeight: layout.touch,
    paddingHorizontal: 10,
    justifyContent: "center",
  },
  doneText: { fontFamily: fonts.ui600, fontSize: 15, color: colors.ink },
});
