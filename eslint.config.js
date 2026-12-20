// ESLint flat config. Architecture boundaries (see CLAUDE.md) are enforced here.
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');
const prettierConfig = require('eslint-config-prettier');

const RN_AND_EXPO = [
  {
    group: ['react', 'react/*', 'react-native', 'react-native/*'],
    message: 'src/domain must stay framework-free.',
  },
  { group: ['expo', 'expo-*', '@expo/*'], message: 'src/domain must stay framework-free.' },
];

module.exports = defineConfig([
  expoConfig,
  prettierConfig,
  {
    ignores: ['dist/*', '.expo/*', 'node_modules/*', 'src/db/migrations/*', 'coverage/*'],
  },
  {
    rules: {
      eqeqeq: ['error', 'always'],
      'no-console': ['warn', { allow: ['warn', 'error'] }],
    },
  },
  {
    // The TypeScript plugin is registered by eslint-config-expo for TS files only.
    files: ['**/*.ts', '**/*.tsx'],
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
    },
  },
  // Rule 1: domain is pure TypeScript.
  {
    files: ['src/domain/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            ...RN_AND_EXPO,
            {
              group: ['drizzle-orm', 'drizzle-orm/*', 'zod', 'zustand', 'i18next', 'react-i18next'],
              message: 'src/domain must stay dependency-free.',
            },
            {
              group: [
                '@/db/*',
                '@/features/*',
                '@/ui/*',
                '@/app/*',
                '@/services/*',
                '@/state/*',
                '@/i18n/*',
                '@/theme/*',
              ],
              message: 'src/domain may only import src/domain.',
            },
          ],
        },
      ],
      'no-restricted-globals': ['error', { name: 'fetch', message: 'No I/O in src/domain.' }],
      'no-restricted-properties': [
        'error',
        {
          object: 'Date',
          property: 'now',
          message: 'Pass the clock in; domain functions must be deterministic.',
        },
        {
          object: 'Math',
          property: 'random',
          message: 'Pass randomness in; domain functions must be deterministic.',
        },
      ],
    },
  },
  // Rule 2: db never touches UI.
  {
    files: ['src/db/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            { group: ['react-native', 'react-native/*'], message: 'src/db must not import UI.' },
            {
              group: ['@/features/*', '@/ui/*', '@/app/*', '@/state/*', '@/theme/*'],
              message: 'src/db must not import UI layers.',
            },
          ],
        },
      ],
    },
  },
  // Rule 3 + 4: features and routes reach data only through hooks/repositories.
  {
    files: ['src/features/**/*.{ts,tsx}', 'src/app/**/*.{ts,tsx}', 'src/ui/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['drizzle-orm', 'drizzle-orm/*', 'expo-sqlite', 'expo-sqlite/*'],
              message: 'Use repository hooks from src/db/hooks instead of touching the database.',
            },
            {
              group: ['@/db/schema', '@/db/schema/*', '@/db/client'],
              message: 'Use repository hooks from src/db/hooks instead of touching the database.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['src/app/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['drizzle-orm', 'drizzle-orm/*', 'expo-sqlite', 'expo-sqlite/*', '@/db/*'],
              message: 'Route files only render screens from src/features.',
            },
          ],
        },
      ],
    },
  },
  {
    files: [
      'scripts/**/*.ts',
      'test/**/*.ts',
      '**/*.test.ts',
      '**/*.test.tsx',
      '*.config.js',
      '*.config.ts',
    ],
    rules: { 'no-console': 'off', 'no-restricted-properties': 'off' },
  },
]);
