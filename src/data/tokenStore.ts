// Where the sign-in passes are kept: the phone's keychain (expo-secure-store).
// The website uses tokenStore.web.ts instead.
import * as SecureStore from 'expo-secure-store';

export const tokenStore = {
  get: (k: string) => SecureStore.getItemAsync(k),
  set: (k: string, v: string) => SecureStore.setItemAsync(k, v),
  remove: (k: string) => SecureStore.deleteItemAsync(k),
};
