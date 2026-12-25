// Lint rules double as architecture rules: each package may only import what its layer allows.
import { builtinModules } from 'node:module';
import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';

const ui = ['react', 'react-dom', 'next', 'next/*', '@mui/*', '@emotion/*', 'react-hook-form'];
const restrict = (patterns, message) => ({
    'no-restricted-imports': [
        'error',
        {
            // Without "node:" a Node API would pass the layers' own rules.
            paths: builtinModules
                .filter((name) => !name.startsWith('node:'))
                .map((name) => ({ name, message: `Write "node:${name}".` })),
            patterns: [
                ...patterns.map((group) => ({ group: [group], message })),
                {
                    regex: '^\\.\\./(.*/)?(src|tools|apps|packages)/',
                    message: 'Import another package by its name (@portal/…).',
                },
            ],
        },
    ],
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
        files: ['packages/config-reader/**'],
        rules: restrict([...ui, '@portal/ui'], 'config-reader reads files only.'),
    },
    {
        files: ['packages/ui/**'],
        rules: restrict(
            ['node:*', '@portal/config-reader', 'server-only'],
            'ui runs in the browser: no Node APIs or config reading.',
        ),
    },
    { files: ['apps/web/**'], rules: restrict([], '') },
    {
        files: ['tools/**'],
        rules: {
            'no-console': 'off',
            ...restrict([...ui, '@portal/ui'], 'tools read config, they draw nothing.'),
        },
    },
    {
        files: ['packages/**', 'apps/web/**'],
        ignores: ['packages/ui/src/portalClient.ts', 'apps/web/src/server/backend-client.ts'],
        rules: {
            // no-restricted-imports does not see import('…').
            'no-restricted-syntax': [
                'error',
                {
                    selector: 'ImportExpression',
                    message: 'Import at the top of the file, where layers are checked.',
                },
            ],
            'no-restricted-globals': [
                'error',
                { name: 'fetch', message: 'Use portalClient.ts (browser) or backend-client.ts (server).' },
            ],
        },
    },
);
