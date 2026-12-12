// The website keeps its sign-in passes in this browser's storage for okidooo.be only.
// (Browsers have no keychain for web pages; signing out removes them.)
export const tokenStore = {
  get: async (k: string) => window.localStorage.getItem(k),
  set: async (k: string, v: string) => window.localStorage.setItem(k, v),
  remove: async (k: string) => window.localStorage.removeItem(k),
};
