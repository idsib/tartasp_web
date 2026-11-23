import eslint from '@eslint/js';
import eslintPluginSvelte from 'eslint-plugin-svelte';
import prettierRecommended from 'eslint-config-prettier';
import globals from 'globals';
import typescriptEslint from 'typescript-eslint';

/**
 * Flat config (ESLint 10).
 *
 * Two points that matter for this codebase:
 *  - `#lib/*` subpath imports are plain TS, so the standard TS rules apply.
 *  - Svelte files need the svelte parser forwarding to the TS parser; the
 *    TS-only rules are scoped to TS files so `.svelte` files stay fast to lint
 *    and never need the (slower) type-aware parser.
 */
export default typescriptEslint.config(
	{
		ignores: [
			'node_modules/**',
			'.svelte-kit/**',
			'build/**',
			'.output/**',
			'.vercel/**',
			'vercel/**',
			'netlify/**',
			'coverage/**',
			'static/**',
			'supabase/**',
			'test-results/**',
			'tests/e2e/test-results/**'
		]
	},

	eslint.configs.recommended,
	...typescriptEslint.configs.recommended,
	prettierRecommended,
	...eslintPluginSvelte.configs['flat/recommended'],

	{
		languageOptions: {
			globals: {
				...globals.browser,
				...globals.node
			}
		}
	},

	{
		files: ['**/*.svelte', '**/*.svelte.ts'],
		languageOptions: {
			parserOptions: {
				parser: typescriptEslint.parser,
				extraFileExtensions: ['.svelte']
			}
		}
	},

	{
		files: ['**/*.config.js', '**/*.config.ts', '**/scripts/**/*.mjs'],
		languageOptions: {
			globals: { ...globals.node }
		}
	},
	{
		// TS-only rules: they assume a TS file, so scoping them avoids both false
		// positives in `.svelte` and the cost of type-aware linting there.
		files: ['**/*.ts'],
		rules: {
			'@typescript-eslint/consistent-type-imports': [
				'error',
				{ prefer: 'type-imports', fixStyle: 'inline-type-imports' }
			],
			'@typescript-eslint/no-explicit-any': 'error',
			'@typescript-eslint/no-unused-vars': [
				'error',
				{ argsIgnorePattern: '^_', varsIgnorePattern: '^_' }
			]
		}
	},

	{
		rules: {
			// Money is integer minor units everywhere; accidental float math is a
			// real bug class, so keep the guard on.
			'no-fallthrough': 'error',
			'no-console': ['warn', { allow: ['warn', 'error', 'info'] }],
			'@typescript-eslint/explicit-function-return-type': 'off'
		}
	},

	// --- Overrides. Last so they win over the rule blocks above. ---------------

	{
		// `.d.ts` files use `import()` type annotations by design: there is no
		// import statement to convert (see src/app.d.ts).
		files: ['**/*.d.ts'],
		rules: {
			'@typescript-eslint/consistent-type-imports': 'off'
		}
	},

	{
		// Build/tooling scripts log progress to stdout on purpose.
		files: ['scripts/**/*.mjs'],
		rules: {
			'no-console': 'off'
		}
	}
);
