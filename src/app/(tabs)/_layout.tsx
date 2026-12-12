import { router } from 'expo-router';
import { TabList, TabSlot, TabTrigger, Tabs } from 'expo-router/ui';
import { TabBarContainer, TabButton } from '@/components/TabBar';
import { pressTodayTab } from '@/components/todayTab';
import { useWebKeys } from '@/components/useWebKeys';

/** Three tabs: Today · Later · Progress, with the custom tab bar from the design system. */
export default function TabsLayout() {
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
      <TabSlot />
      <TabList asChild>
        <TabBarContainer>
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
