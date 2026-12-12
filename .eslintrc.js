// Correctness-focused lint config: ESLint + TypeScript + React + hooks recommended rules.
// Formatting/style rules (quotes, commas, import order) are deliberately not enforced.
module.exports = {
  root: true,
  parser: '@typescript-eslint/parser',
  parserOptions: { ecmaVersion: 2020, sourceType: 'module', ecmaFeatures: { jsx: true } },
  extends: [
    'eslint:recommended',
    'plugin:@typescript-eslint/recommended',
    'plugin:react/recommended',
    'plugin:react/jsx-runtime',
    'plugin:react-hooks/recommended',
  ],
  plugins: ['@typescript-eslint', 'react', 'react-hooks'],
  env: { browser: true, es2020: true, webextensions: true, jest: true, node: true },
  settings: { react: { version: 'detect' } },
  ignorePatterns: ['dist/', 'dist-web/', 'coverage/', 'node_modules/', '*.config.js', 'src/content-scripts/'],
  rules: {
    'react/prop-types': 'off', // TypeScript types the props
    '@typescript-eslint/no-explicit-any': 'warn',
    '@typescript-eslint/no-unused-vars': ['warn', { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrors: 'none' }],
  },
};
