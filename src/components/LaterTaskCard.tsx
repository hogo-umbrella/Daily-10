import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { layout } from "@/theme";
import { LaterRow, type RowAction } from "./LaterRow";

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
  reduced: boolean;
};

/** A coloured Later card (Next, Someday, review list) with swipe rows. Renders nothing without rows. */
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
  reduced,
}: Props) {
  const [openId, setOpenId] = useState<string | null>(null);
  if (rows.length === 0) return null;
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
});
