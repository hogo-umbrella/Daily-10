import { Redirect } from 'expo-router';

/**
 * Return address of the sign-in (daily10://auth, or exp://…/--/auth in Expo Go). The browser
 * session normally catches it first; if the link opens the app instead, go to Account and data.
 */
export default function AuthReturn() {
  return <Redirect href="/menu/account" />;
}
