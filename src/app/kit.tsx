import { Redirect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { BirthdayBoxes } from '@/components/BirthdayBox';
import { PrimaryButton, SecondaryButton } from '@/components/Buttons';
import { DayCard } from '@/components/DayCard';
import { Field } from '@/components/Field';
import { Screen } from '@/components/Screen';
import { Segments } from '@/components/Segments';
import { Sheet } from '@/components/Sheet';
import { TopBar } from '@/components/TopBar';
import { UndoBar } from '@/components/UndoBar';
import { colors, fonts } from '@/theme';
import { DEV_TOOLS } from '@/devTools';

/**
 * Developer-only component sheet (not linked from the app). Open it in Expo Go with
 * exp://127.0.0.1:8081/--/kit to check the shared components against the designs.
 */
function KitScreen() {
  const [seg, setSeg] = useState<'Every day' | 'Times a week' | 'Set days'>('Every day');
  const [sheet, setSheet] = useState(false);
  const [undo, setUndo] = useState<string | null>(null);
  const clearUndo = useCallback(() => setUndo(null), []);
  return (
    <Screen>
      <TopBar back={{ label: 'Back' }} title="Kit" right="none" />
      <ScrollView contentContainerStyle={styles.content} style={{ marginHorizontal: -20 }}>
        <Text style={styles.h}>Card lines: done, highlight, repeat rhythm, ten filled lines</Text>
        <BirthdayBoxes birthdays={[{ id: 'kit', name: 'Lotte' }]} onClose={() => {}} />
        <DayCard
          lines={[
            { id: '1', text: 'Kitchen quote', highlight: true, done: true },
            { id: '2', text: '7-minute workout', done: true },
            { id: '3', text: 'Padel 18:00' },
            { id: '4', text: 'Send invoice', rhythm: 'every month, 1st' },
            { id: '5', text: 'Sport', needsChoice: true },
            { id: '6', text: 'Eat healthy' },
            { id: '7', text: 'Slides for Friday' },
            { id: '8', text: 'Call the bank' },
            { id: '9', text: 'Read 20 min' },
            { id: '10', text: 'In bed at 22:00' },
          ]}
        />
        <Text style={styles.h}>Field</Text>
        <Field label="Name, as it shows on your card" placeholder="Who" />
        <Text style={styles.h}>Segments</Text>
        <Segments
          options={['Every day', 'Times a week', 'Set days'] as const}
          value={seg}
          onChange={setSeg}
          tone="green"
        />
        <PrimaryButton label="Open a sheet" onPress={() => setSheet(true)} />
        <SecondaryButton label="Show the Undo bar" onPress={() => setUndo('Pick up parcel deleted')} />
        <UndoBar message={undo} onUndo={clearUndo} onTimeout={clearUndo} />
      </ScrollView>
      <Sheet visible={sheet} onClose={() => setSheet(false)} accessibilityLabel="Example sheet">
        <Text style={styles.sheetTitle}>Kitchen quote</Text>
        <PrimaryButton label="Mark as done" onPress={() => setSheet(false)} />
        <View style={{ height: 8 }} />
      </Sheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { gap: 12, paddingHorizontal: 20, paddingBottom: 60 },
  h: { fontFamily: fonts.ui600, fontSize: 13, color: colors.mutedStrong, paddingTop: 8 },
  sheetTitle: { fontFamily: fonts.ui600, fontSize: 17, color: colors.ink },
});

/** Only in development: a release build (TestFlight, App Store) goes to the first screen. */
export default function Kit() {
  if (!DEV_TOOLS) return <Redirect href="/" />;
  return <KitScreen />;
}
