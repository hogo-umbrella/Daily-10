import Constants from 'expo-constants';
import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { DeleteSheet, EndLine, MenuHeader, MenuRow, menuStyles } from '@/components/MenuParts';
import { Screen } from '@/components/Screen';
import { menu, notifyChanged, useTodayKey } from '@/data';
import { cancelReminders } from '@/notifications';
import { colors, fonts } from '@/theme';

/**
 * Menu → Account and data (App-Menu last phone). There are no accounts until the last phase,
 * so "Signed in as" says the data is on this phone only and Sign out is not shown.
 */
export default function Account() {
  const today = useTodayKey();
  const [askDelete, setAskDelete] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  const exportData = async () => {
    setNote(null);
    try {
      await Share.share({ title: 'Daily 10 data', message: menu.exportJson() });
    } catch {
      setNote('The share sheet could not open.');
    }
  };

  const version = Constants.expoConfig?.version ?? '1.0';

  return (
    <Screen bottomInset>
      <ScrollView contentContainerStyle={menuStyles.scroll}>
        <MenuHeader title="Account and data" />
        <View style={{ height: 4 }} />
        <MenuRow title="Signed in as" value="Not signed in · this phone only" chevron={false} />
        <MenuRow title="Export my data…" onPress={exportData} />
        <EndLine />
        {note ? <Text style={styles.note}>{note}</Text> : null}
        <View style={{ height: 20 }} />
        <MenuRow title="Delete everything…" color={colors.delete} borderTop={false} onPress={() => setAskDelete(true)} />
        <View style={{ flex: 1 }} />
        <Text style={styles.version}>Daily 10, version {version.replace(/\.0$/, '')}</Text>
      </ScrollView>
      <DeleteSheet
        visible={askDelete}
        title="Delete everything?"
        text="Every resolution, habit, task, project, birthday and setting on this phone is deleted. This cannot be undone."
        confirmLabel="Delete everything"
        onCancel={() => setAskDelete(false)}
        onConfirm={() => {
          setAskDelete(false);
          menu.deleteEverything(today);
          cancelReminders();
          notifyChanged();
          setTimeout(() => {
            router.dismissAll();
            router.replace('/');
          }, 280);
        }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  note: { fontFamily: fonts.ui400, fontSize: 14, color: colors.mutedStrong, paddingTop: 8 },
  version: { fontFamily: fonts.ui400, fontSize: 13, color: colors.mutedStrong, minHeight: 44, textAlignVertical: 'center', paddingTop: 14 },
});
