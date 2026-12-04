import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { BirthdayBox } from '@/components/BirthdayBox';
import type { CardLineData } from '@/components/CardLine';
import { DayCard } from '@/components/DayCard';
import { Screen } from '@/components/Screen';
import { TopBar } from '@/components/TopBar';
import { formatDayTitle } from '@/lib/dates';

// Placeholder content: the sample card from App-Home (first phone). Real data comes in Phase 2.
const SAMPLE: CardLineData[] = [
  { id: 'kitchen', text: 'Kitchen quote', highlight: true },
  { id: 'workout', text: '7-minute workout' },
  { id: 'sport', text: 'Sport', needsChoice: true },
  { id: 'eat', text: 'Eat healthy' },
  { id: 'read', text: 'Read 20 min' },
  { id: 'bed', text: 'In bed at 22:00' },
];

export default function Today() {
  const [lines, setLines] = useState(SAMPLE);
  const toggle = (id: string) =>
    setLines((ls) => ls.map((l) => (l.id === id ? { ...l, done: !l.done } : l)));

  return (
    <Screen style={styles.screen}>
      <TopBar title={formatDayTitle(new Date())} />
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <BirthdayBox names={['Lotte']} />
        <DayCard lines={lines} onToggle={toggle} />
        <View style={{ height: 24 }} />
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: {},
  // Full-width scroll area so the card shadow is not clipped at the sides.
  scroll: { flex: 1, marginHorizontal: -20 },
  content: { gap: 8, paddingHorizontal: 20, paddingTop: 8, paddingBottom: 20 },
});
