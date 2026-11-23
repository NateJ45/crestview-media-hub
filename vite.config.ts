import { defineConfig } from 'vitest/config';
import adapter from '@sveltejs/adapter-cloudflare';
import { sveltekit } from '@sveltejs/kit/vite';

const PROSEMIRROR = [
	'prosemirror-commands',
	'prosemirror-dropcursor',
	'prosemirror-gapcursor',
	'prosemirror-history',
	'prosemirror-inputrules',
	'prosemirror-keymap',
	'prosemirror-model',
	'prosemirror-schema-list',
	'prosemirror-state',
	'prosemirror-tables',
	'prosemirror-transform',
	'prosemirror-view'
];

export default defineConfig({
	plugins: [
		sveltekit({
			compilerOptions: {
				// Force runes mode for the project, except for libraries. Can be removed in svelte 6.
				runes: ({ filename }) =>
					filename.split(/[/\\]/).includes('node_modules') ? undefined : true
			},
			adapter: adapter()
		})
	],
	// Dev only: without this the SSR dep optimizer bundles a second copy of @sveltejs/kit
	// next to better-auth, and fail() from a form action stops being recognised (500).
	// The prosemirror packages are excluded too: pre-bundled, they load two copies of
	// prosemirror-model and /my/learn, /my/news and search 500 in dev.
	ssr: { optimizeDeps: { exclude: ['@sveltejs/kit', ...PROSEMIRROR] } },
	test: {
		expect: { requireAssertions: true },
		projects: [
			{
				extends: './vite.config.ts',
				test: {
					name: 'server',
					environment: 'node',
					include: ['src/**/*.{test,spec}.{js,ts}'],
					exclude: ['src/**/*.svelte.{test,spec}.{js,ts}']
				}
			}
		]
	}
});
