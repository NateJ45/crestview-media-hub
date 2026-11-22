// The round-trip proof on real guides. Guide text never lives in the repo, so this reads an
// export of live D1 from outside it and is skipped when none is given:
//
//   npx wrangler d1 execute crestview-media-hub --remote --json \
//     --command "SELECT id, slug, archived_at, body FROM wiki_pages" > <scratch>/pages.json
//   WIKI_LIVE_EXPORT=<scratch>/pages.json npx vitest run src/lib/wiki/rich/roundtrip-live
//
// For every guide that is not archived it checks, and prints counts only (never text):
//   1. load then save with no edit gives back the Markdown byte for byte;
//   2. every block written fresh (as if each one had been edited) reads the same in the reader;
//   3. each block edited on its own, the rest untouched, reads the same;
//   4. the reader's HTML for (2) matches the original's, once whitespace is collapsed.
import { readFileSync } from 'node:fs';
import { render } from 'svelte/server';
import { describe, expect, it } from 'vitest';
import WikiBody from '../../components/wiki/WikiBody.svelte';
import { parseWiki } from '../markdown.js';
import { blockNode, blocksFromDoc } from './doc.js';
import { freshMarkdown, loadMarkdown, readingOf, sameReading, saveMarkdown } from './roundtrip.js';
import { schema } from './schema.js';

const file = process.env.WIKI_LIVE_EXPORT;

interface Row {
	id: string;
	slug: string;
	archived_at: string | null;
	body: string;
}

const html = (md: string) =>
	render(WikiBody, { props: { doc: parseWiki(md), interactive: false } })
		.body.replace(/<!--[\s\S]*?-->/g, '')
		.replace(/\s+/g, ' ')
		.replace(/> </g, '><');

describe.skipIf(!file)('round trip on the live guides', () => {
	const rows: Row[] = file
		? (JSON.parse(readFileSync(file, 'utf8'))[0].results as Row[]).filter((r) => !r.archived_at)
		: [];

	it('has the guides', () => {
		console.log(`guides: ${rows.length}`);
		expect(rows.length).toBeGreaterThan(0);
	});

	it.each(rows.map((r) => [r.slug, r] as const))('%s', (_slug, row) => {
		const md = row.body;
		const loaded = loadMarkdown(md);
		expect(loaded.problem, 'safe to open formatted').toBeNull();

		// 1. No edit: identical.
		expect(saveMarkdown(loaded, loaded.doc)).toBe(md);

		// 2. Every block fresh.
		const fresh = freshMarkdown(loaded.doc);
		const want = parseWiki(md).blocks;
		if (!sameReading(want, parseWiki(fresh).blocks)) {
			expect(readingOf(parseWiki(fresh).blocks)).toEqual(readingOf(want));
		}
		expect(sameReading(want, blocksFromDoc(loaded.doc))).toBe(true);

		// 3. One block edited at a time (a copy of the block is a new object, so it is
		// written fresh while every other block keeps its source).
		const kids: ReturnType<typeof blockNode>[] = [];
		loaded.doc.forEach((c) => kids.push(c));
		let bad = 0;
		kids.forEach((_k, i) => {
			const copy = kids.map((k, j) => (j === i ? k.copy(k.content) : k));
			const doc = schema.nodes.doc.create(null, copy);
			if (!sameReading(want, parseWiki(saveMarkdown(loaded, doc)).blocks)) bad++;
		});
		expect(bad, 'blocks that change when edited alone').toBe(0);

		// 4. Same HTML from the reader.
		expect(html(fresh)).toBe(html(md));
	});
});
