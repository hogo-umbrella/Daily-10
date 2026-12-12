// Under the reminder switches (Menu → Reminders, Menu → Weekly review): says plainly when the
// phone will not show Okido's reminders, with the one step that fixes it.
import { useEffect, useState } from 'react';
import { AppState, StyleSheet, Text, View } from 'react-native';
import { useDataVersion } from '@/data';
import {
  openPhoneSettings,
  permissionStatus,
  requestPermission,
  rescheduleReminders,
  wantsReminders,
  type PermissionStatus,
} from '@/notifications';
import { colors, fonts } from '@/theme';
import { SecondaryButton } from './Buttons';

export function NotificationStatus() {
  const version = useDataVersion();
  const [status, setStatus] = useState<PermissionStatus | null>(null);

  useEffect(() => {
    const check = () => permissionStatus().then(setStatus);
    check();
    // Coming back from the Settings app: look again.
    const sub = AppState.addEventListener('change', (s) => s === 'active' && check());
    return () => sub.remove();
  }, [version]);

  if (!status || status === 'granted' || !wantsReminders()) return null;

  if (status === 'undetermined') {
    return (
      <View style={styles.box}>
        <Text style={styles.text}>Your phone has not been asked yet, so no reminders are sent.</Text>
        <SecondaryButton
          label="Allow notifications"
          onPress={async () => {
            if (await requestPermission()) await rescheduleReminders();
            setStatus(await permissionStatus());
          }}
        />
      </View>
    );
  }
  return (
    <View style={styles.box}>
      <Text style={styles.text}>
        Notifications for Okido are off in the iPhone Settings, so no reminders are sent. In Settings, tap
        Notifications and switch on Allow Notifications.
      </Text>
      <SecondaryButton label="Open Settings" onPress={openPhoneSettings} />
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: 12, paddingTop: 16 },
  text: { fontFamily: fonts.ui400, fontSize: 14, lineHeight: 20, color: colors.mutedStrong },
});
