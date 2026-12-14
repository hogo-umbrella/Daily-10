// The back burner as a shelf (design App-Burners-Path, screens 1–4, 10b): closed, one plain card
// at the foot of the page ("Back burner · 4 projects ›"; no stacked edges, owner 14 Dec 2026);
// open, a panel of titles with › (or Start when the front burner is empty) and "+ Add a project".
import { useRef, useState, type ComponentRef } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { BURNER_TEXT, shelfCount } from '@/lib/burners';
import { colors, fonts } from '@/theme';

const ACTION = '#3A4A3D';
const START = '#34503A';

export type ShelfTitle = { id: string; name: string };

/** The closed shelf: one plain card. */
export function ClosedShelf({ count, onOpen }: { count: number; onOpen: () => void }) {
  return (
    <Pressable
      onPress={onOpen}
      accessibilityRole="button"
      accessibilityLabel={`${BURNER_TEXT.backBurner}, ${shelfCount(count)}`}
      accessibilityHint="Opens the back burner"
      style={({ pressed }) => [styles.closed, pressed && { opacity: 0.85 }]}
    >
      <Text style={styles.closedTitle} maxFontSizeMultiplier={1.4}>
        {BURNER_TEXT.backBurner}
      </Text>
      <Text style={styles.closedCount} maxFontSizeMultiplier={1.4}>
        {shelfCount(count)} ›
      </Text>
    </Pressable>
  );
}

type PanelProps = {
  titles: ShelfTitle[];
  /** 'open': opened over the path (› and Fold away); 'choose': the empty front burner (Start). */
  mode: 'open' | 'choose';
  onPressTitle: (id: string) => void;
  onAdd: (name: string) => void;
  onFold?: () => void;
  /** Rounded on every corner and lifted (choose), or a sheet from the bottom (open). */
  floating?: boolean;
  /** The most the list of titles may take before it scrolls. */
  maxListHeight?: number;
  onTyping?: (on: boolean) => void;
  /**
   * Website (Web-Burners-Path): `note` in place of the tap wording, the count as a plain number,
   * "Fold away" without ⌄ on tablet and laptop, Start as an outlined button, and on a laptop
   * "Open…" on the row under the mouse.
   */
  web?: { note: string; foldChevron: boolean; startButton: boolean; hoverOpen: boolean };
};

/** The open shelf, or the lifted "Choose from the back burner" panel. */
export function ShelfPanel({ titles, mode, onPressTitle, onAdd, onFold, floating, maxListHeight, onTyping, web }: PanelProps) {
  const [adding, setAdding] = useState(false);
  const inputRef = useRef<ComponentRef<typeof TextInput>>(null);
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const draft = useRef('');
  const choose = mode === 'choose';

  const submit = () => {
    const t = draft.current.trim();
    if (!t) {
      inputRef.current?.blur();
      return;
    }
    onAdd(t);
    draft.current = '';
    inputRef.current?.clear();
  };

  return (
    <View style={[styles.panel, floating ? styles.floating : styles.sheet]}>
      <View style={styles.head}>
        <Text style={styles.headTitle} accessibilityRole="header" maxFontSizeMultiplier={1.4}>
          {choose ? BURNER_TEXT.chooseFromBack : `${BURNER_TEXT.backBurner} · ${titles.length}`}
        </Text>
        {choose ? (
          <Text style={styles.headRight} maxFontSizeMultiplier={1.4}>
            {web ? titles.length : shelfCount(titles.length)}
          </Text>
        ) : (
          <Pressable onPress={onFold} accessibilityRole="button" accessibilityLabel={BURNER_TEXT.foldAway} style={styles.fold}>
            <Text style={styles.headRight} maxFontSizeMultiplier={1.4}>
              {BURNER_TEXT.foldAway}
              {web && !web.foldChevron ? '' : ' ⌄'}
            </Text>
          </Pressable>
        )}
      </View>
      {!choose && !adding ? <Text style={styles.note}>{web?.note ?? BURNER_TEXT.shelfNote}</Text> : null}
      <ScrollView
        ref={scrollRef}
        onContentSizeChange={() => {
          // While typing a title the field (at the end of the list) stays in view.
          if (adding) scrollRef.current?.scrollToEnd({ animated: false });
        }}
        style={maxListHeight ? { maxHeight: maxListHeight } : undefined}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        bounces={false}
      >
        {titles.map((t) => (
          <Pressable
            key={t.id}
            onPress={() => onPressTitle(t.id)}
            accessibilityRole="button"
            accessibilityLabel={choose ? `${t.name}. Start` : t.name}
            accessibilityHint={choose ? 'Puts it on the front burner' : 'Opens it'}
            style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
              styles.row,
              web?.hoverOpen && !choose && hovered && styles.rowHover,
              pressed && { opacity: 0.6 },
            ]}
          >
            {({ hovered }: { hovered?: boolean }) => (
              <>
                <Text style={styles.rowText} numberOfLines={1}>
                  {t.name}
                </Text>
                {choose ? (
                  web?.startButton ? (
                    <View style={styles.startBox}>
                      <Text style={styles.startBoxText}>Start</Text>
                    </View>
                  ) : (
                    <Text style={styles.start}>Start</Text>
                  )
                ) : web?.hoverOpen && hovered ? (
                  <Text style={styles.open}>Open…</Text>
                ) : (
                  <Text style={styles.chevron}>›</Text>
                )}
              </>
            )}
          </Pressable>
        ))}
        {adding ? (
          <View style={styles.fieldWrap}>
            <TextInput
              ref={inputRef}
              autoFocus
              defaultValue=""
              onChangeText={(t) => {
                draft.current = t;
              }}
              onSubmitEditing={submit}
              onFocus={() => onTyping?.(true)}
              onBlur={() => {
                draft.current = '';
                setAdding(false);
                onTyping?.(false);
              }}
              placeholder="Project title"
              placeholderTextColor={colors.placeholder}
              returnKeyType="done"
              submitBehavior="submit"
              // The website keeps the field open after Enter too (react-native-web reads blurOnSubmit).
              {...WEB_KEEP_OPEN}
              autoCapitalize="sentences"
              selectionColor={colors.green}
              cursorColor={colors.green}
              accessibilityLabel="New project title"
              accessibilityHint={BURNER_TEXT.addBar}
              style={styles.field}
            />
            {/* Under the field rather than on the keyboard: iOS 26 draws its keyboard over an accessory bar. */}
            <Text style={styles.fieldNote}>{BURNER_TEXT.addBar}</Text>
          </View>
        ) : (
          <Pressable
            onPress={() => setAdding(true)}
            accessibilityRole="button"
            accessibilityLabel={BURNER_TEXT.addProject}
            style={({ pressed }) => [styles.row, styles.addRow, pressed && { opacity: 0.6 }]}
          >
            <Text style={styles.addPlus}>+</Text>
            <Text style={styles.addText}>{BURNER_TEXT.addProject}</Text>
          </Pressable>
        )}
      </ScrollView>
    </View>
  );
}

/** react-native-web ignores submitBehavior; without this Enter would close the field. */
const WEB_KEEP_OPEN = Platform.OS === 'web' ? ({ blurOnSubmit: false } as object) : {};

const styles = StyleSheet.create({
  closed: {
    height: 60,
    backgroundColor: colors.card,
    borderRadius: 6,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    shadowColor: 'rgb(60,40,20)',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 2,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.hairline,
  },
  closedTitle: { fontFamily: fonts.ui600, fontSize: 15, color: colors.ink },
  closedCount: { fontFamily: fonts.ui400, fontSize: 13, color: colors.muted },
  panel: { backgroundColor: colors.card, paddingTop: 16, paddingHorizontal: 20, paddingBottom: 18, gap: 8 },
  sheet: {
    borderTopLeftRadius: 12,
    borderTopRightRadius: 12,
    shadowColor: 'rgb(60,40,20)',
    shadowOffset: { width: 0, height: -10 },
    shadowOpacity: 0.14,
    shadowRadius: 14,
    elevation: 8,
  },
  floating: {
    borderRadius: 12,
    shadowColor: 'rgb(60,40,20)',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
    elevation: 4,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.hairline,
  },
  head: { height: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  headTitle: { fontFamily: fonts.ui600, fontSize: 16, color: colors.ink },
  headRight: { fontFamily: fonts.ui500, fontSize: 14, color: ACTION },
  fold: { minHeight: 44, justifyContent: 'center', paddingLeft: 12 },
  note: { fontFamily: fonts.ui400, fontSize: 13, color: colors.mutedStrong, paddingBottom: 4 },
  row: {
    height: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    borderTopWidth: 1,
    borderTopColor: colors.cardLine,
  },
  rowText: { flex: 1, fontFamily: fonts.ui400, fontSize: 16, color: colors.ink },
  chevron: { fontFamily: fonts.ui400, fontSize: 18, color: colors.muted },
  start: { fontFamily: fonts.ui600, fontSize: 14, color: START },
  rowHover: { backgroundColor: '#EFEADF', marginHorizontal: -10, paddingHorizontal: 10, borderRadius: 6 },
  open: { fontFamily: fonts.ui600, fontSize: 14, color: colors.ink },
  startBox: { height: 32, paddingHorizontal: 12, borderWidth: 1, borderColor: colors.green, borderRadius: 7, justifyContent: 'center' },
  startBoxText: { fontFamily: fonts.ui600, fontSize: 13, color: colors.green },
  addRow: { justifyContent: 'flex-start', gap: 10, borderBottomWidth: 1, borderBottomColor: colors.cardLine },
  addPlus: { width: 14, textAlign: 'center', fontFamily: fonts.ui400, fontSize: 18, color: ACTION },
  addText: { fontFamily: fonts.ui400, fontSize: 15, color: ACTION },
  fieldWrap: { paddingTop: 8, gap: 6 },
  field: {
    height: 48,
    borderWidth: 2,
    borderColor: colors.green,
    borderRadius: 8,
    backgroundColor: colors.card,
    paddingHorizontal: 14,
    fontFamily: fonts.ui400,
    fontSize: 16,
    color: colors.ink,
  },
  fieldNote: { fontFamily: fonts.ui400, fontSize: 13, color: colors.mutedStrong },
});
