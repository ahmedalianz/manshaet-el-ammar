const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  { ignores: ['dist/**', '.expo/**', 'node_modules/**', 'backend/**', 'android/**', 'ios/**', 'modules/**/android/build/**', 'modules/**/android/.gradle/**'] },
  expoConfig,
]);
