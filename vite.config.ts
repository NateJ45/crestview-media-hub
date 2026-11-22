import { defineConfig } from 'vitest/config';
import adapter from '@sveltejs/adapter-cloudflare';
import { sveltekit } from '@sveltejs/kit/vite';
import { expandThemeCss } from './src/lib/theme-css.ts';

export default defineConfig({
	plugins: [
		// Dark tokens are written once in app.css; this adds the system-follows copy.
		{
			name: 'theme-dark-tokens',
			enforce: 'pre',
			transform(code, id) {
				return id.split('?')[0].endsWith('/src/app.css') ? expandThemeCss(code) : null;
			}
		},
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
	ssr: { optimizeDeps: { exclude: ['@sveltejs/kit'] } },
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
