import js from '@eslint/js';
import globals from 'globals';

export default [
  { ignores: ['mp/', 'ort/'] },
  js.configs.recommended,
  {
    languageOptions: {
      globals: { ...globals.browser, ...globals.node, ort: 'readonly', Holistic: 'readonly', Hands: 'readonly' },
    },
    rules: {
      complexity: ['error', 12],
      eqeqeq: 'error',
      'max-depth': ['error', 3],
      'max-len': ['error', { code: 130 }],
      'max-lines-per-function': ['error', 60],
      'no-shadow': 'error',
      'no-var': 'error',
      'object-shorthand': 'error',
      'prefer-const': 'error',
      'prefer-template': 'error',
    },
  },
];
