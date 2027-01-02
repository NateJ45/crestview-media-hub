// Every section draws its own id, in every style: that is how the Dock, a #link, the editor's preview
// and "Edit this section" (site/EditHere) find it. Without one on the page top, the pill at the top of
// Home opened the section below it.
import { describe, expect, it, vi } from 'vitest';
import { render } from 'svelte/server';
import { emptyBlock } from '#lib/blocks/edit.js';
import { BLOCKS } from '#lib/blocks/registry.js';
import type { Block, BlockType } from '#lib/blocks/types.js';
import { defaultPage, PAGE_SLUGS } from '#lib/content/pages/index.js';

const state = vi.hoisted(() => ({
	page: { url: new URL('https://hub.example/'), data: {} as Record<string, unknown> }
}));
vi.mock('$app/state', () => state);

const { default: PageBlocks } = await import('./PageBlocks.svelte');

const draw = (blocks: Block[]) => render(PageBlocks, { props: { blocks } }).body;
const ids = (html: string) => [...html.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]);
const pages = PAGE_SLUGS.map((slug) => ({ slug, blocks: defaultPage(slug).blocks }));

/** One section of each kind in each style, with a real page's words where a page has that kind. */
const sections = (Object.keys(BLOCKS) as BlockType[]).flatMap((type) => {
	const words = pages.flatMap((p) => p.blocks).find((b) => b.type === type) ?? emptyBlock(type, []);
	const styles = BLOCKS[type].fields.find((f) => f.name === 'variant')?.options ?? [''];
	return styles.map((variant) => ({
		name: variant ? `${type}, ${variant}` : type,
		block: { ...words, hidden: false, ...(variant && { variant }) } as Block
	}));
});

/** These draw nothing until there is something to show: pictures, quotes, numbers, clips, the feed. */
const WAITS = ['gallery', 'voices', 'figures', 'filmStrip', 'sermons'];

describe('a section can be found by its id', () => {
	it('in every style', () => {
		const lost = sections.filter(({ block }) => !ids(draw([block])).includes(block.id));
		expect(lost.map((s) => s.name)).toEqual(WAITS);
	});

	it.each(pages)('once on $slug', ({ blocks }) => {
		const drawn = ids(draw(blocks));
		const twice = blocks.filter((b) => drawn.filter((id) => id === b.id).length > 1);
		expect(twice.map((b) => b.id)).toEqual([]);
	});
});
