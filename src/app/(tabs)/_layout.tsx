import { router } from 'expo-router';
import { Platform } from 'react-native';
import { TabList, TabSlot, TabTrigger, Tabs } from 'expo-router/ui';
import { TabBarContainer, TabButton } from '@/components/TabBar';
import { pressTodayTab } from '@/components/todayTab';
import { useWebKeys } from '@/components/useWebKeys';
import { useWebLayout } from '@/components/useWebLayout';
import { WideShell } from '@/components/WideShell';

// Website: the screen may shrink to the window, so a long day scrolls instead of pushing the tab
// bar below the window (the default only grows).
const WEB_SLOT = Platform.OS === 'web' ? { flexGrow: 1, flexShrink: 1, flexBasis: 0, minHeight: 0 } : undefined;

/** Three tabs: Today · Later · Progress, with the custom tab bar from the design system. */
export default function TabsLayout() {
  // Website on a tablet or laptop: the sidebar takes the place of the tab bar (design DToday).
  const wide = useWebLayout() !== 'phone';
  // Website: 1 2 3 go to the tabs (1 also comes back to today, like tapping the tab), M opens the Menu.
  useWebKeys((a) => {
    if (a === 'tabToday') {
      router.navigate('/today');
      pressTodayTab();
    } else if (a === 'tabLater') router.navigate('/later');
    else if (a === 'tabProgress') router.navigate('/progress');
    else if (a === 'menu') router.push('/menu');
    else return false;
    return true;
  });
  return (
    <Tabs>
      {wide ? (
        <WideShell>
          <TabSlot style={WEB_SLOT} />
        </WideShell>
      ) : (
        <TabSlot style={WEB_SLOT} />
      )}
      <TabList asChild>
        <TabBarContainer style={wide ? { display: 'none' } : undefined}>
          <TabTrigger name="today" href="/today" asChild>
            <TabButton onTap={pressTodayTab}>Today</TabButton>
          </TabTrigger>
          <TabTrigger name="later" href="/later" asChild>
            <TabButton>Later</TabButton>
          </TabTrigger>
          <TabTrigger name="progress" href="/progress" asChild>
            <TabButton>Progress</TabButton>
          </TabTrigger>
        </TabBarContainer>
      </TabList>
    </Tabs>
  );
}
