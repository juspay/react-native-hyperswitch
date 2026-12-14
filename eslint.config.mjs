import { fixupConfigRules } from '@eslint/compat';
import { FlatCompat } from '@eslint/eslintrc';
import js from '@eslint/js';
import prettier from 'eslint-plugin-prettier';
import { defineConfig } from 'eslint/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const compat = new FlatCompat({
  baseDirectory: __dirname,
  recommendedConfig: js.configs.recommended,
  allConfig: js.configs.all,
});

export default defineConfig([
  {
    extends: fixupConfigRules(compat.extends('@react-native', 'prettier')),
    plugins: { prettier },
    languageOptions: {
      parserOptions: {
        requireConfigFile: false,
      },
    },
    rules: {
      'react/react-in-jsx-scope': 'off',
      'prettier/prettier': [
        "error",
        {
          "quoteProps": "consistent",
          "singleQuote": true,
          "tabWidth": 2,
          "trailingComma": "es5",
          "useTabs": false
        }
      ],
    },
  },
  {
    ignores: [
      '**/node_modules/',
      '**/lib/',
      '**/build/',
      '**/example/',
      'packages/@juspay-tech/hyperswitch-client-core/**',
      'packages/@juspay-tech/react-native-hyperswitch/src/codegen/core/**',
      '**/*.bs.js',
      '**/*.res.js',
      '**/*.gen.tsx'
    ],
  },
]);
