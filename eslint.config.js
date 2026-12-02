// V-23: ESLint nur für die zwei React-Hook-Regeln, ohne Stilregeln (Formatierung bleibt frei).
// In src/platform und src/state (Sync, Speicher, Zustand) sind Verstöße Fehler, sonst zunächst Warnungen.
import reactHooks from 'eslint-plugin-react-hooks';
import tseslint from 'typescript-eslint';

const hookRules = (level) => ({
  'react-hooks/rules-of-hooks': level,
  'react-hooks/exhaustive-deps': level,
});

export default [
  { ignores: ['dist/**', 'dist-worker/**', 'docs/**', 'node_modules/**', 'test-results/**', 'playwright-report/**', '.claude/**'] },
  {
    files: ['src/**/*.{ts,tsx}'],
    languageOptions: { parser: tseslint.parser, ecmaVersion: 'latest', sourceType: 'module' },
    // @typescript-eslint ist nur registriert, damit vorhandene eslint-disable-Kommentare gültig bleiben.
    plugins: { 'react-hooks': reactHooks, '@typescript-eslint': tseslint.plugin },
    linterOptions: { reportUnusedDisableDirectives: 'off' },
    rules: hookRules('warn'),
  },
  {
    files: ['src/platform/**/*.{ts,tsx}', 'src/state/**/*.{ts,tsx}'],
    rules: hookRules('error'),
  },
];
