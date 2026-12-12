// @ts-check
const eslint = require('@eslint/js');
const { defineConfig } = require('eslint/config');
const tseslint = require('typescript-eslint');
const angular = require('angular-eslint');
const oops = require('./tools/eslint/oops-rules.js');

const NO_ENUM = {
  selector: 'TSEnumDeclaration',
  message:
    'No enum. Use an as-const object plus a union: const X = { A: "a" } as const; type X = (typeof X)[keyof typeof X].',
};

const NO_RESTING_UNKNOWN = [
  {
    selector: 'PropertyDefinition > TSTypeAnnotation > TSUnknownKeyword',
    message: 'unknown may not rest on a field. Narrow it where it arrives.',
  },
  {
    selector: 'TSTypeAliasDeclaration > TSUnknownKeyword',
    message: 'unknown may not rest in a type alias. Narrow it where it arrives.',
  },
];

module.exports = defineConfig([
  {
    ignores: [
      'dist/**',
      'redirect/**',
      'supabase/functions/**',
      '.angular/**',
      '**/database.types.ts',
    ],
  },
  {
    files: ['**/*.ts'],
    plugins: { oops },
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: __dirname },
    },
    extends: [
      eslint.configs.recommended,
      tseslint.configs.recommendedTypeChecked,
      tseslint.configs.stylistic,
      angular.configs.tsRecommended,
    ],
    processor: angular.processInlineTemplates,
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-unsafe-assignment': 'error',
      '@typescript-eslint/no-unsafe-member-access': 'error',
      '@typescript-eslint/no-unsafe-call': 'error',
      '@typescript-eslint/no-unsafe-return': 'error',
      '@typescript-eslint/no-unsafe-argument': 'error',
      '@typescript-eslint/no-non-null-assertion': 'error',
      '@typescript-eslint/explicit-module-boundary-types': 'error',
      '@typescript-eslint/consistent-type-assertions': ['error', { assertionStyle: 'never' }],

      'no-restricted-syntax': ['error', NO_ENUM, ...NO_RESTING_UNKNOWN],

      complexity: ['error', 10],
      'max-depth': ['error', 3],
      'max-params': ['error', 4],
      'max-lines-per-function': [
        'error',
        { max: 60, skipBlankLines: true, skipComments: true, IIFEs: true },
      ],
      'max-nested-callbacks': ['error', 3],
      'no-else-return': ['error', { allowElseIf: false }],
      'no-nested-ternary': 'error',
      'no-param-reassign': 'error',
      'no-console': 'error',
      eqeqeq: ['error', 'always'],
      'prefer-const': 'error',
      'no-var': 'error',
      'object-shorthand': 'error',

      'oops/max-injected-services': ['error', { max: 7 }],

      '@angular-eslint/prefer-on-push-component-change-detection': 'error',
      '@angular-eslint/use-lifecycle-interface': 'error',
      '@angular-eslint/directive-selector': [
        'error',
        { type: 'attribute', prefix: 'app', style: 'camelCase' },
      ],
      '@angular-eslint/component-selector': [
        'error',
        { type: 'element', prefix: 'app', style: 'kebab-case' },
      ],
    },
  },
  {
    files: ['libs/ui-core/**/*.ts', 'libs/ui-feature/**/*.ts'],
    rules: {
      '@angular-eslint/component-selector': [
        'error',
        { type: 'element', prefix: 'oops-ui', style: 'kebab-case' },
      ],
      'no-restricted-imports': [
        'error',
        { patterns: ['@oops/infrastructure', '@oops/data-access', '@oops/implementations'] },
      ],
    },
  },
  {
    files: ['libs/implementations/**/*.ts'],
    rules: {
      '@angular-eslint/component-selector': [
        'error',
        { type: 'element', prefix: 'oops-implementations', style: 'kebab-case' },
      ],
    },
  },
  {
    files: ['libs/data-access/**/*.ts', 'libs/infrastructure/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        { patterns: ['@oops/ui-core', '@oops/ui-feature', '@oops/implementations'] },
      ],
    },
  },
  {
    files: ['libs/types/**/*.ts'],
    rules: { 'no-restricted-imports': ['error', { patterns: ['@oops/*'] }] },
  },
  {
    files: ['**/*.spec.ts'],
    rules: {
      'max-lines-per-function': 'off',
      'max-nested-callbacks': 'off',
      '@typescript-eslint/no-unsafe-assignment': 'off',
      '@typescript-eslint/no-unsafe-member-access': 'off',
      '@typescript-eslint/consistent-type-assertions': 'off',
      '@typescript-eslint/require-await': 'off',
      '@typescript-eslint/explicit-module-boundary-types': 'off',
    },
  },
  {
    files: ['tools/**/*.js', '*.config.js'],
    extends: [eslint.configs.recommended],
    languageOptions: { sourceType: 'commonjs' },
    rules: { 'max-lines-per-function': 'off', complexity: 'off' },
  },
  {
    files: ['**/*.html'],
    extends: [angular.configs.templateRecommended, angular.configs.templateAccessibility],
    rules: {},
  },
]);
