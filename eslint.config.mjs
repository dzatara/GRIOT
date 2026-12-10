import tseslint from 'typescript-eslint';

/**
 * Layer boundaries, enforced rather than documented.
 *
 *   contracts  <- depended on by everyone, depends on nothing
 *   ui         <- may see contracts, tokens, i18n. Never storage, AI, platform or modules.
 *   platform   <- device APIs. May see contracts, never ui.
 *   data       <- SQLite. May see contracts, never ui or platform.
 *   ai         <- may see contracts. Never SQLite.
 *
 * A violation here fails CI; it is cheaper than discovering the coupling at T20.
 */
export default tseslint.config(
  {
    ignores: [
      'node_modules/**',
      '_bakeoff/**',
      'dist/**',
      'web-build/**',
      '.expo/**',
      'coverage/**',
      'scripts/**',
    ],
  },
  ...tseslint.configs.recommended,
  {
    files: ['src/ui/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: [
                '../data/*', '../../data/*', '@/data/*', '**/data/**',
                '../ai/*', '../../ai/*', '@/ai/*', '**/ai/**',
                '../platform/*', '../../platform/*', '@/platform/*', '**/platform/**',
                '../modules/*', '../../modules/*', '@/modules/*', '**/modules/**',
                'expo-sqlite', 'expo-secure-store', 'expo-file-system', 'expo-notifications',
              ],
              message:
                'The UI layer renders view-models. Storage, AI, platform and module code reach it through a container, never by import.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['src/platform/**/*.ts', 'src/data/**/*.ts', 'src/ai/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['../ui/*', '../../ui/*', '@/ui/*', 'react-native-reanimated', 'expo-blur'],
              message: 'Lower layers must not know the UI exists.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['src/ai/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['../data/*', '../../data/*', '@/data/*', 'expo-sqlite'],
              message: 'The AI layer takes a repository interface; it never opens the database.',
            },
          ],
        },
      ],
    },
  },
  {
    // Jest's setup file runs before the module system is in play and must stay CommonJS, exactly like the
    // Metro and Babel configs.
    files: ['jest.setup.js'],
    rules: { '@typescript-eslint/no-require-imports': 'off' },
  },
  {
    // Metro and Babel configs are CommonJS by requirement, not by preference.
    files: ['*.config.js', 'babel.config.js', 'metro.config.js'],
    rules: { '@typescript-eslint/no-require-imports': 'off' },
  },
  {
    // Expo config plugins and local-module entry points are loaded by Node, not bundled by Metro,
    // so they must stay CommonJS.
    files: ['modules/**/plugin/**/*.js', 'modules/**/app.plugin.js', 'modules/**/index.js', 'plugins/**/*.js'],
    rules: { '@typescript-eslint/no-require-imports': 'off' },
  },
  {
    rules: {
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
      'no-console': ['warn', { allow: ['warn', 'error'] }],
    },
  },
);
