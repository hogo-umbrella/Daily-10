import { useRef, useState, type ComponentRef } from "react";
import { StyleSheet, TextInput, View } from "react-native";
import { colors, fonts, layout } from "@/theme";
import { FaintLine, LaterRow, type RowAction } from "./LaterRow";

export type LaterTaskRow = { id: string; text: string; note?: string | null };

type Props = {
  rows: LaterTaskRow[];
  background: string;
  borderColor: string;
  rightActions: RowAction[];
  leftActions: RowAction[];
  fullRight?: string;
  fullLeft?: string;
  onAction: (id: string, key: string) => void;
  onPress: (id: string) => void;
  onToggle: (id: string) => void;
  /** Adds a task to this list; the faint "Add a task" line is hidden when missing. */
  onAdd?: (text: string) => void;
  reduced: boolean;
};

/** A coloured Later card (Next, Someday, review list) with swipe rows and "Add a task" last. */
export function LaterTaskCard({
  rows,
  background,
  borderColor,
  rightActions,
  leftActions,
  fullRight,
  fullLeft,
  onAction,
  onPress,
  onToggle,
  onAdd,
  reduced,
}: Props) {
  const [openId, setOpenId] = useState<string | null>(null);
  const [typing, setTyping] = useState(false);
  const inputRef = useRef<ComponentRef<typeof TextInput>>(null);
  const draft = useRef("");

  // Done adds the task and keeps the keyboard open; done on an empty field closes it.
  const submit = () => {
    const t = draft.current.trim();
    if (!t) {
      inputRef.current?.blur();
      return;
    }
    onAdd?.(t);
    draft.current = "";
    inputRef.current?.clear();
    setTimeout(() => {
      if (!draft.current) inputRef.current?.clear();
    }, 0);
  };

  return (
    <View style={[styles.shadow, { backgroundColor: background }]}>
      <View style={styles.clip}>
        {rows.map((r, i) => (
          <LaterRow
            key={r.id}
            id={r.id}
            text={r.text}
            note={r.note}
            background={background}
            borderColor={borderColor}
            first={i === 0}
            rightActions={rightActions}
            leftActions={leftActions}
            fullRight={fullRight}
            fullLeft={fullLeft}
            onAction={onAction}
            onPress={onPress}
            onToggle={onToggle}
            openId={openId}
            setOpenId={setOpenId}
            reduced={reduced}
          />
        ))}
        {onAdd ? (
          <FaintLine
            label="Add a task"
            first={rows.length === 0}
            borderColor={borderColor}
            onPress={() => {
              setOpenId(null);
              setTyping(true);
            }}
          >
            {typing ? (
              <TextInput
                ref={inputRef}
                autoFocus
                defaultValue=""
                onChangeText={(t) => {
                  draft.current = t;
                }}
                onSubmitEditing={submit}
                onBlur={() => {
                  draft.current = "";
                  setTyping(false);
                }}
                placeholder="Add a task"
                placeholderTextColor={colors.placeholder}
                returnKeyType="done"
                submitBehavior="submit"
                autoCapitalize="sentences"
                selectionColor={colors.green}
                cursorColor={colors.green}
                accessibilityLabel="Add a task"
                style={styles.input}
              />
            ) : null}
          </FaintLine>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  // Shadow 0 10 24 rgba(60,40,20,0.12) on the outer view; the inner one clips swiped rows.
  shadow: {
    borderRadius: layout.cardRadius,
    shadowColor: "rgb(60,40,20)",
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.12,
    shadowRadius: 12,
    elevation: 4,
  },
  clip: { borderRadius: layout.cardRadius, overflow: "hidden" },
  input: {
    flex: 1,
    minHeight: layout.row,
    fontFamily: fonts.ui400,
    fontSize: 15,
    color: colors.ink,
    padding: 0,
  },
});
