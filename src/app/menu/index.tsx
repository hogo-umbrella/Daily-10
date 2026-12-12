import { Redirect } from 'expo-router';
import { MenuList } from '@/components/MenuList';
import { Screen } from '@/components/Screen';
import { TopBar } from '@/components/TopBar';
import { useWebLayout } from '@/components/useWebLayout';

/** Menu: six rows, each opens one screen (App-Menu.png, first phone). */
export default function Menu() {
  // Website on a laptop: the rows stay on the left, so the Menu opens on its first screen.
  if (useWebLayout() === 'laptop') return <Redirect href="/menu/resolutions" />;
  return (
    <Screen>
      <TopBar title="Menu" right="close" />
      <MenuList />
    </Screen>
  );
}
