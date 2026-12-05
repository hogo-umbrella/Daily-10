import { router } from 'expo-router';
import { useRef, useState, type ComponentRef } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { PrimaryButton } from '@/components/Buttons';
import { Field } from '@/components/Field';
import { Screen } from '@/components/Screen';
import { STEP_BORDER, STEP_INK } from '@/components/StepList';
import { TopBar } from '@/components/TopBar';
import { notifyChanged, repo } from '@/data';
import { MAX_ACTIVE_PROJECTS, MAX_STEPS } from '@/lib/later';
import { colors, fonts, layout } from '@/theme';

/** New project card (App-Project-New). No tab bar. */
export default function NewProject() {
  const name = useRef('');
  const byWhen = useRef('');
  // Step fields are uncontrolled; there is always one empty "Next step" field at the end.
  const steps = useRef<string[]>([]);
  const [rows, setRows] = useState(1);
  const inputs = useRef<(ComponentRef<typeof TextInput> | null)[]>([]);
  const [activeCount] = useState(() => repo.activeProjectCount());
  const [missingName, setMissingName] = useState(false);

  const create = () => {
    if (!name.current.trim()) {
      setMissingName(true);
      return;
    }
    repo.createProject(name.current, byWhen.current, steps.current);
    notifyChanged();
    router.back();
  };

  return (
    <Screen bottomInset>
      <View style={styles.bar}>
        <TopBar back={{ label: 'Cancel', chevron: false, onPress: () => router.back() }} />
        <Text style={styles.barTitle} pointerEvents="none">
          New project card
        </Text>
      </View>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        showsVerticalScrollIndicator={false}
      >
        <Field
          label="What is it?"
          defaultValue=""
          onChangeText={(t) => {
            name.current = t;
            if (missingName && t.trim()) setMissingName(false);
          }}
          returnKeyType="next"
          onSubmitEditing={() => inputs.current[0]?.focus()}
        />
        <Field
          label="Done by (optional)"
          defaultValue=""
          onChangeText={(t) => {
            byWhen.current = t;
          }}
          returnKeyType="next"
          onSubmitEditing={() => inputs.current[0]?.focus()}
        />
        <View style={styles.group}>
          <Text style={styles.label}>First steps</Text>
          <View style={styles.card}>
            {Array.from({ length: rows }, (_, i) => (
              <View key={i} style={[styles.stepRow, i > 0 && styles.stepBorder]}>
                <View style={styles.circle} />
                <TextInput
                  ref={(r) => {
                    inputs.current[i] = r;
                  }}
                  defaultValue=""
                  onChangeText={(t) => {
                    steps.current[i] = t;
                    // Typing on the last field opens a new empty one under it.
                    if (i === rows - 1 && t.trim() && rows < MAX_STEPS) setRows(rows + 1);
                  }}
                  placeholder="Next step"
                  placeholderTextColor={colors.placeholder}
                  returnKeyType="done"
                  submitBehavior={i < rows - 1 ? 'submit' : 'blurAndSubmit'}
                  onSubmitEditing={() => inputs.current[i + 1]?.focus()}
                  autoCapitalize="sentences"
                  selectionColor={colors.green}
                  cursorColor={colors.green}
                  accessibilityLabel={`Step ${i + 1}`}
                  style={styles.stepInput}
                />
              </View>
            ))}
          </View>
          <Text style={styles.small}>A card holds ten.</Text>
        </View>
        {activeCount >= MAX_ACTIVE_PROJECTS ? (
          <Text style={styles.note}>
            You have three active cards. This one starts parked until one of them is done, unless you swap it in.
          </Text>
        ) : null}
        {missingName ? <Text style={styles.small}>Give the card a name first.</Text> : null}
      </ScrollView>
      <PrimaryButton label="Create card" onPress={create} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  bar: { justifyContent: 'center' },
  barTitle: {
    position: 'absolute',
    left: 0,
    right: 0,
    textAlign: 'center',
    fontFamily: fonts.ui400,
    fontSize: 13,
    color: colors.muted,
  },
  scroll: { flex: 1, marginHorizontal: -layout.padX },
  content: { paddingHorizontal: layout.padX, paddingTop: 8, paddingBottom: 24, gap: 14 },
  group: { gap: 6 },
  label: { fontFamily: fonts.ui400, fontSize: 13, color: colors.mutedStrong },
  card: {
    backgroundColor: colors.project,
    borderRadius: layout.cardRadius,
    paddingVertical: 4,
    paddingHorizontal: 20,
    shadowColor: 'rgb(60,40,20)',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.12,
    shadowRadius: 12,
    elevation: 4,
  },
  stepRow: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 12 },
  stepBorder: { borderTopWidth: 1, borderTopColor: STEP_BORDER },
  circle: { width: 12, height: 12, borderRadius: 6, borderWidth: 1.5, borderColor: STEP_INK },
  stepInput: { flex: 1, minHeight: 48, fontFamily: fonts.ui400, fontSize: 15, color: colors.ink, padding: 0 },
  small: { fontFamily: fonts.ui400, fontSize: 13, lineHeight: 18, color: colors.mutedStrong },
  note: {
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: colors.hairline,
    fontFamily: fonts.serif400,
    fontSize: 15,
    lineHeight: 22,
    color: colors.note,
  },
});
