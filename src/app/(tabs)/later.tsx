import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { ListCard, type ListRow } from '@/components/ListCard';
import { Screen } from '@/components/Screen';
import { Segments } from '@/components/Segments';
import { TopBar } from '@/components/TopBar';
import { colors } from '@/theme';

// Placeholder content from App-Later-Next.png. The real Later tab comes in Phase 4.
const LISTS = ['Next', 'Someday', 'Projects'] as const;
type List = (typeof LISTS)[number];

const NEXT: ListRow[] = [
  { id: '1', text: 'Call the bank', note: 'from Mon 15' },
  { id: '2', text: 'Renew parking permit', note: 'from Tue 16' },
  { id: '3', text: 'Pick up parcel', note: 'from Tue 16' },
  { id: '4', text: 'Book New York flights' },
  { id: '5', text: 'Order printer ink', note: 'from Mon 15' },
];
const SOMEDAY: ListRow[] = [
  { id: '1', text: 'Learn woodturning' },
  { id: '2', text: 'Photo book 2025' },
  { id: '3', text: 'Try the Sunday market' },
  { id: '4', text: 'Repaint the hallway' },
  { id: '5', text: 'A weekend by the sea' },
];
const PROJECTS: ListRow[] = [
  { id: '1', text: 'Renovation' },
  { id: '2', text: 'New York trip' },
  { id: '3', text: 'Garden' },
];

export default function Later() {
  const [list, setList] = useState<List>('Next');
  return (
    <Screen>
      <View style={styles.head}>
        <TopBar title="Later" />
        <Segments options={LISTS} value={list} onChange={setList} accessibilityLabel="Lists" />
      </View>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {list === 'Next' ? (
          <ListCard rows={NEXT} background={colors.next} lastLine="Add a task" />
        ) : list === 'Someday' ? (
          <ListCard rows={SOMEDAY} background={colors.someday} lastLine="Add a task" />
        ) : (
          <ListCard rows={PROJECTS} background={colors.project} lastLine="New project" plain />
        )}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  head: { gap: 10 },
  scroll: { flex: 1, marginHorizontal: -20 },
  content: { paddingHorizontal: 20, paddingTop: 20, paddingBottom: 24 },
});
