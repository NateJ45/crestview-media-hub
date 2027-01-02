import { defineConfig } from 'vitest/config';
import adapter from '@sveltejs/adapter-cloudflare';
import { sveltekit } from '@sveltejs/kit/vite';
import { readFileSync } from 'node:fs';
import { cspDirectives, realtimeUrlFrom } from './src/lib/csp.ts';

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

/**
 * Two indexes only pass components on: the UI kit's and the block editor's. Without this the bundler
 * keeps everything an index names together, so every signed-in page downloaded every chart, table and
 * board in one 50 KB file (docs/PERFORMANCE.md "Full pass, 2026-12-19"), and a page that only shows a
 * guide's words downloaded the editor that writes them. With it a page takes what it uses. An index
 * listed here must do nothing of its own when it loads.
 */
const INDEXES = /[\\/]src[\\/]lib[\\/](components[\\/]ui|editor)[\\/]index\.ts$/;
const indexByPiece = {
	name: 'hub:index-by-piece',
	transform(code: string, id: string) {
		return INDEXES.test(id.split('?')[0]) ? { code, map: null, moduleSideEffects: false } : null;
	}
};

export default defineConfig({
	plugins: [
		indexByPiece,
		sveltekit({
			compilerOptions: {
				// Force runes mode for the project, except for libraries. Can be removed in svelte 6.
				runes: ({ filename }) =>
					filename.split(/[/\\]/).includes('node_modules') ? undefined : true
			},
			// Local runs and tests never reach out to Cloudflare: the Workers AI binding (wrangler.jsonc)
			// would otherwise need a sign-in to start a remote session, which CI does not have.
			adapter: adapter({ platformProxy: { remoteBindings: false } }),
			// Small stylesheets go into the page's <style> instead of one request each: a public page
			// asked for about 25 render-blocking CSS files of 1 to 4 KB, each a round trip on a slow
			// phone before the first paint (docs/PERFORMANCE.md "Public pages, 2026-12-05").
			// style-src already allows inline styles; bigger files stay cached files.
			inlineStyleThreshold: 4096,
			// Enforced Content Security Policy (since 2026-12-10) (src/lib/csp.ts, docs/REFERENCE.md "Security headers"): nonces for
			// SvelteKit's inline scripts and the two in app.html. The realtime socket's host comes from
			// wrangler.jsonc, so a change of address needs no change here.
			csp: {
				mode: 'auto',
				directives: cspDirectives(realtimeUrlFrom(readFileSync('wrangler.jsonc', 'utf8')))
			}
		})
	],
	// Dev only: without this the SSR dep optimizer bundles a second copy of @sveltejs/kit
	// next to better-auth, and fail() from a form action stops being recognised (500).
	// The prosemirror packages are excluded too: pre-bundled, they load two copies of
	// prosemirror-model and /my/learn, /my/news and search 500 in dev.
	// `include` lists the server deps the optimizer otherwise finds one by one on the first requests
	// after a cold start: each find rebuilt the cache and reloaded mid-request, so those requests
	// 500'd ("file does not exist ... deps_ssr") or ran against two copies of Svelte, where the
	// hero's `page.data` read failed with state_read_outside_render. Dev only; production is
	// bundled whole.
	ssr: {
		optimizeDeps: {
			exclude: ['@sveltejs/kit', ...PROSEMIRROR],
			include: [
				'better-auth',
				'better-auth/api',
				'better-auth/client',
				'better-auth/cookies',
				'better-auth/svelte-kit',
				'better-auth/plugins/email-otp',
				'better-auth/plugins/magic-link',
				'@better-auth/passkey',
				'@better-auth/passkey/client',
				'marked',
				'gsap',
				'gsap/ScrollTrigger',
				'gsap/SplitText'
			]
		}
	},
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
