const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
// Drizzle migrations are .sql files (Drizzle Expo guide).
config.resolver.sourceExts.push('sql');

module.exports = config;
