import { TabList, TabSlot, TabTrigger, Tabs } from 'expo-router/ui';
import { TabBarContainer, TabButton } from '@/components/TabBar';
import { pressTodayTab } from '@/components/todayTab';

/** Three tabs: Today · Later · Progress, with the custom tab bar from the design system. */
export default function TabsLayout() {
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
