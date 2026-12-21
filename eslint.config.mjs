// Lint rules double as architecture rules: each package may only import what its layer allows.
import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';

const ui = ['react', 'react-dom', 'next', 'next/*', '@mui/*', '@emotion/*', 'react-hook-form'];
const restrict = (patterns, message) => ({
    'no-restricted-imports': ['error', { patterns: patterns.map((group) => ({ group: [group], message })) }],
});

export default tseslint.config(
    { ignores: ['**/.next/**', '**/node_modules/**', 'backend/**', 'schema/**', '**/next-env.d.ts'] },
    ...tseslint.configs.recommended,
    {
        files: ['**/*.{ts,tsx}'],
        plugins: { 'react-hooks': reactHooks },
        rules: {
            'react-hooks/rules-of-hooks': 'error',
            'react-hooks/exhaustive-deps': 'warn',
            '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
            '@typescript-eslint/consistent-type-imports': 'error',
            eqeqeq: ['error', 'smart'],
            'no-console': ['error', { allow: ['error', 'warn'] }],
        },
    },
    {
        files: ['packages/engine/**'],
        rules: restrict(
            [...ui, 'node:*', '@portal/*'],
            'engine is pure: no UI, no Node APIs, no other packages.',
        ),
    },
    {
        files: ['packages/config-fs/**'],
        rules: restrict([...ui, '@portal/ui'], 'config-fs reads files only.'),
    },
    {
        files: ['packages/ui/**'],
        rules: restrict(
            ['node:*', '@portal/config-fs', 'server-only'],
            'ui runs in the browser: no Node APIs or config reading.',
        ),
    },
    { files: ['tools/**'], rules: { 'no-console': 'off' } },
);
