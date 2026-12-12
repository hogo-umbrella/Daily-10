/**
 * Development screens (/dev, /kit) and, on the website, opening screens without signing in.
 * On in development, and in a local website check built with EXPO_PUBLIC_WEB_PREVIEW=1
 * (never set for the App Store build or the okidooo.be website).
 */
export const DEV_TOOLS = __DEV__ || process.env.EXPO_PUBLIC_WEB_PREVIEW === '1';
