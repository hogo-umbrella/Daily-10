// Metro (the dev server) config: the default, but it must not look inside server/
// (the Render web service has its own node_modules).
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
const serverDir = new RegExp(`^${__dirname.replace(/[/\\\\]/g, '[/\\\\]')}[/\\\\]server[/\\\\].*`);
config.resolver.blockList = [].concat(config.resolver.blockList ?? [], serverDir);
module.exports = config;
