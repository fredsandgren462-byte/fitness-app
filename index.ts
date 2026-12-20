// Custom entry: polyfills must load before the app (see Expo Router "custom entry point" docs).
// Hermes has no Intl.PluralRules; i18next needs it for plurals. The polyfill only installs itself when missing.
import 'intl-pluralrules';
import './logbox';
import 'expo-router/entry';
