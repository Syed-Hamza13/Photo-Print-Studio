import js from '@eslint/js';
import react from 'eslint-plugin-react';
import globals from 'globals';

/**
 * One flat config for the whole workspace.
 *
 * The rules chosen are the ones that catch mistakes this codebase can actually
 * make — an unused import that hides a missing wiring, a `console.log` of
 * something photographic escaping into a log, a comparison that was meant to be
 * assignment. Style is left to the reviewer.
 */

export default [
  { ignores: ['**/dist/**', '**/node_modules/**', 'client/.vite/**', 'CNAME'] },

  js.configs.recommended,

  {
    files: ['client/**/*.{js,jsx}'],
    languageOptions: {
      ecmaVersion: 2024,
      sourceType: 'module',
      globals: { ...globals.browser },
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
    plugins: { react },
    settings: { react: { version: 'detect' } },
    rules: {
      ...react.configs.flat.recommended.rules,
      'react/prop-types': 'off',
      'react/no-unknown-property': 'off',
      'react/react-in-jsx-scope': 'off',
    },
  },

  {
    files: ['server/**/*.js', 'scripts/**/*.{js,mjs}'],
    languageOptions: { ecmaVersion: 2024, sourceType: 'module', globals: { ...globals.node } },
    rules: {
      // Everything that reaches stdout goes through the logger, which is written to
      // be provably silent about filenames, paths and image bytes.
      'no-console': 'error',
    },
  },

  {
    files: ['server/src/utils/logger.js', 'scripts/dev.mjs'],
    rules: { 'no-console': 'off' },
  },

  {
    files: ['shared/**/*.js'],
    languageOptions: { ecmaVersion: 2024, sourceType: 'module', globals: { ...globals.browser } },
    rules: { 'no-restricted-globals': ['error', 'window', 'document', 'localStorage', 'fetch', 'require'] },
  },

  {
    files: ['**/*.test.js', 'client/src/engines/pdf/tests/helpers.js'],
    languageOptions: { globals: { ...globals.node } },
    rules: {
      'no-console': 'off',
      // Expected values here are full-precision floats on purpose: a PDF point is
      // 2.83464567…, and rounding the literal would round away the defect being tested.
      'no-loss-of-precision': 'off',
    },
  },

  {
    rules: {
      'no-unused-vars': ['error', { args: 'after-used', caughtErrors: 'none', ignoreRestSiblings: true }],
      'no-var': 'error',
      'prefer-const': ['error', { destructuring: 'all' }],
      eqeqeq: ['error', 'always', { null: 'ignore' }],
      'no-param-reassign': ['error', { props: false }],
      // Decoding one image at a time is deliberate — it bounds peak memory. Every
      // waiver says so at the line that takes the trade-off.
      'no-await-in-loop': 'error',
      'require-await': 'off',
    },
  },
];
