// Metro (the dev server) config: the default, but it must not look inside server/
// (the Render web service has its own node_modules).
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
const serverDir = new RegExp(`^${__dirname.replace(/[/\\\\]/g, '[/\\\\]')}[/\\\\]server[/\\\\].*`);
config.resolver.blockList = [].concat(config.resolver.blockList ?? [], serverDir);
// The website (expo-sqlite on the web) runs SQLite as WebAssembly in a worker, which needs the .wasm
// file served and these two headers (the same ones the Render website sets, render.yaml).
config.resolver.assetExts.push('wasm');
config.server.enhanceMiddleware = (middleware) => (req, res, next) => {
  res.setHeader('Cross-Origin-Embedder-Policy', 'credentialless');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  middleware(req, res, next);
};
module.exports = config;
