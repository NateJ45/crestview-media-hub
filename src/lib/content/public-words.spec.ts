// One word for one thing (DESIGN.md "Words for a non-technical leader", 2027-01-02): a visitor and a
// leader read "schedule", never "rota" or "roster". This reads the words on the public pages, the
// email answer pages, sign-in, and the help a leader sees while building a page.
import { describe, expect, it } from 'vitest';

const files = import.meta.glob<string>(
	[
		'/src/routes/\\(public\\)/**/*.{svelte,ts}',
		'/src/lib/components/{blocks,go,public,signin,site}/**/*.svelte',
		'/src/lib/content/**/*.ts',
		'/src/lib/blocks/*.ts',
		'/src/lib/privacy.ts',
		'!/src/**/*.spec.ts'
	],
	{ query: '?raw', import: 'default', eager: true }
);

/** The file without its comments: those are for us, and may use the code's own word. */
const spoken = (src: string): string =>
	src
		.replace(/<!--[\s\S]*?-->/g, '')
		.replace(/\/\*[\s\S]*?\*\//g, '')
		.replace(/^\s*\/\/.*$/gm, '')
		.replace(/\s\/\/ .*$/gm, '');

/** "the rota", "your rota emails", "team rota": a word in a sentence, not a name in the code. */
const OLD_WORD = /\b(?:the|a|an|our|your|team|this|that|no|on) (?:rota|roster)\b.*/i;

describe('public words', () => {
	it('reads the files it is meant to', () => {
		for (const place of [
			'routes/(public)/sign-in/',
			'components/go/',
			'components/blocks/',
			'lib/blocks/'
		])
			expect(
				Object.keys(files).some((f) => f.includes(place)),
				place
			).toBe(true);
	});

	it('say schedule, never rota or roster', () => {
		const found = Object.entries(files).flatMap(([path, src]) => {
			const hit = spoken(src).match(OLD_WORD);
			return hit ? [`${path}: ${hit[0].slice(0, 60)}`] : [];
		});
		expect(found).toEqual([]);
	});
});
