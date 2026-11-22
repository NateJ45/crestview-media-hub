// Wiki Markdown parsing. Invented guide text only.
import { describe, expect, it } from 'vitest';
import { parseWiki, plainText, safeImageUrl, safeLinkUrl, sections } from './markdown';
import type { Block, Inline } from './types';

const first = (md: string): Block => parseWiki(md).blocks[0];
const types = (md: string) => parseWiki(md).blocks.map((b) => b.t);
const text = (children: Inline[]): string =>
	children.map((i) => (i.t === 'br' ? ' ' : 'text' in i ? i.text : text(i.children))).join('');
const json = (x: unknown) => JSON.stringify(x);

describe('blocks', () => {
	it('reads every block type', () => {
		const md = [
			'## Setup',
			'',
			'A **bold** and *soft* word with `code` and a [link](https://example.com).',
			'',
			'- one',
			'- two',
			'',
			'1. Plug in the desk',
			'2. Turn it on',
			'',
			'| Name | Job |',
			'| --- | --- |',
			'| Sam | Sound |',
			'',
			'```',
			'ls',
			'```',
			'',
			'> Sam said hello',
			'',
			'---',
			'',
			'![The desk](/wiki/asset/abc123)'
		].join('\n');
		expect(types(md)).toEqual([
			'heading',
			'p',
			'list',
			'steps',
			'table',
			'code',
			'quote',
			'hr',
			'image'
		]);
		const p = parseWiki(md).blocks[1] as Extract<Block, { t: 'p' }>;
		expect(p.children.map((i) => i.t)).toEqual([
			'text',
			'strong',
			'text',
			'em',
			'text',
			'code',
			'text',
			'link',
			'text'
		]);
		const table = parseWiki(md).blocks[4] as Extract<Block, { t: 'table' }>;
		expect(text(table.header[1])).toBe('Job');
		expect(text(table.rows[0][0])).toBe('Sam');
		expect(parseWiki(md).blocks[8]).toEqual({
			t: 'image',
			src: '/wiki/asset/abc123',
			alt: 'The desk'
		});
	});

	it('gives headings unique ids and lists them', () => {
		const doc = parseWiki('## Fader\n\n### Fader\n\n## Fader\n\n#### Deep\n\n# Top');
		expect(doc.headings.map((h) => h.id)).toEqual(['fader', 'fader-2', 'fader-3', 'deep', 'top']);
		expect(doc.headings.map((h) => h.level)).toEqual([2, 3, 2, 4, 2]);
	});

	it('tells numbered steps from nested lists', () => {
		const doc = parseWiki('1. Plug in\n   1. the cable\n   2. the desk\n2. Switch on\n   - wait');
		expect(doc.blocks).toHaveLength(1);
		const steps = doc.blocks[0] as Extract<Block, { t: 'steps' }>;
		expect(steps.t).toBe('steps');
		expect(steps.items).toHaveLength(2);
		const nested = steps.items[0].find((b) => b.t === 'list') as Extract<Block, { t: 'list' }>;
		expect(nested.ordered).toBe(true);
		expect(steps.items[1].some((b) => b.t === 'list' && !b.ordered)).toBe(true);
		// a bulleted list is never steps
		expect(first('- a\n- b').t).toBe('list');
	});

	it('reads the four callout variants with and without a title', () => {
		for (const v of ['tip', 'warning', 'fix', 'note'] as const) {
			const c = first(`> [!${v}] Short title\n> Body line`) as Extract<Block, { t: 'callout' }>;
			expect(c.t).toBe('callout');
			expect(c.variant).toBe(v);
			expect(c.title).toBe('Short title');
			expect(c.blocks.map((b) => b.t)).toEqual(['p']);
		}
		const bare = first('> [!tip]\n> Just the body') as Extract<Block, { t: 'callout' }>;
		expect(bare.title).toBeNull();
		expect(text((bare.blocks[0] as Extract<Block, { t: 'p' }>).children)).toBe('Just the body');
		// one line after the tag with nothing under it is the body, not a title
		const one = first('> [!warning] Mute the mics first') as Extract<Block, { t: 'callout' }>;
		expect(one.title).toBeNull();
		expect(text((one.blocks[0] as Extract<Block, { t: 'p' }>).children)).toBe(
			'Mute the mics first'
		);
		// an ordinary quote stays a quote
		expect(first('> Pat said so').t).toBe('quote');
	});

	it('turns details and summary into a block with Markdown inside', () => {
		const md = [
			'<details>',
			'<summary>If the desk is silent</summary>',
			'',
			'- Check the **mute** button',
			'',
			'1. Press reset',
			'',
			'</details>',
			'',
			'After text'
		].join('\n');
		const doc = parseWiki(md);
		expect(doc.blocks.map((b) => b.t)).toEqual(['details', 'p']);
		const d = doc.blocks[0] as Extract<Block, { t: 'details' }>;
		expect(d.summary).toBe('If the desk is silent');
		expect(d.blocks.map((b) => b.t)).toEqual(['list', 'steps']);
	});

	it('reads a details block written on one line and closes an unclosed one', () => {
		const d = first('<details><summary>Quick</summary>\nBody **text**\n</details>') as Extract<
			Block,
			{ t: 'details' }
		>;
		expect(d.t).toBe('details');
		expect(d.summary).toBe('Quick');
		expect(d.blocks[0].t).toBe('p');
		const open = first('<details><summary>Open</summary>\n\nStill here') as Extract<
			Block,
			{ t: 'details' }
		>;
		expect(open.blocks.map((b) => b.t)).toEqual(['p']);
	});

	it('turns a bare YouTube line into a video and leaves other links alone', () => {
		expect(first('https://www.youtube.com/watch?v=dQw4w9WgXcQ')).toEqual({
			t: 'video',
			id: 'dQw4w9WgXcQ'
		});
		expect(first('https://youtu.be/dQw4w9WgXcQ?t=5')).toEqual({ t: 'video', id: 'dQw4w9WgXcQ' });
		expect(first('Watch https://youtu.be/dQw4w9WgXcQ now').t).toBe('p');
		expect(first('https://www.youtube.com/watch?v=short').t).toBe('p');
	});

	it('lifts an image out of a paragraph', () => {
		const doc = parseWiki('See ![the rack](/wiki/asset/rack1) here');
		expect(doc.blocks.map((b) => b.t)).toEqual(['p', 'image', 'p']);
	});
});

describe('safety', () => {
	it('keeps only allowed link schemes', () => {
		for (const ok of [
			'https://example.com/a',
			'http://example.com',
			'mailto:sam@example.com',
			'tel:5550100',
			'/wiki/sound/desk',
			'#fader'
		]) {
			expect(safeLinkUrl(ok)).toBe(ok);
		}
		for (const bad of [
			'javascript:alert(1)',
			'JaVaScRiPt:alert(1)',
			'java\tscript:alert(1)',
			' javascript:alert(1)',
			'data:text/html,<b>x</b>',
			'vbscript:x',
			'file:///c:/x',
			'//evil.example',
			'/\\evil.example',
			'relative/path',
			''
		]) {
			expect(safeLinkUrl(bad)).toBeNull();
		}
	});

	it('keeps only wiki assets and https for images', () => {
		expect(safeImageUrl('/wiki/asset/abc_123-x')).toBe('/wiki/asset/abc_123-x');
		expect(safeImageUrl('https://example.com/a.png')).toBe('https://example.com/a.png');
		for (const bad of [
			'http://example.com/a.png',
			'data:image/png;base64,AAAA',
			'javascript:alert(1)',
			'/other/path.png',
			'/wiki/asset/../../x',
			'assets/a.png'
		]) {
			expect(safeImageUrl(bad)).toBeNull();
		}
	});

	it('drops a javascript: or data: link to its text', () => {
		const p = first('[click me](javascript:alert(1)) and [safe](https://example.com)') as Extract<
			Block,
			{ t: 'p' }
		>;
		expect(p.children.filter((i) => i.t === 'link')).toHaveLength(1);
		expect(text(p.children)).toBe('click me and safe');
		expect(json(parseWiki('[x](data:text/html;base64,AAAA)'))).not.toContain('data:');
	});

	it('shows a disallowed image as its alt text', () => {
		const doc = parseWiki('![Sam at the desk](javascript:alert(1))');
		expect(doc.blocks.map((b) => b.t)).toEqual(['p']);
		expect(json(doc)).not.toContain('javascript');
		expect(json(parseWiki('![x](data:image/png;base64,AAAA)'))).not.toContain('data:');
		expect(json(parseWiki('![x](http://example.com/a.png)'))).not.toContain('example.com');
	});

	it('turns raw script and event-handler HTML into text', () => {
		const doc = parseWiki('<script>alert(1)</script>\n\nHello <img src=x onerror=alert(1)> world');
		// no block or inline kind can carry markup: only text nodes hold the raw tags
		expect(doc.blocks.every((b) => b.t === 'p')).toBe(true);
		const all = doc.blocks.flatMap((b) => (b.t === 'p' ? b.children : []));
		expect(all.every((i) => i.t === 'text')).toBe(true);
		expect(text(all)).toContain('<script>alert(1)</script>');
		expect(text(all)).toContain('<img src=x onerror=alert(1)>');
		expect(json(doc)).not.toContain('"t":"image"');
	});

	it('turns an iframe and unknown tags into text', () => {
		const doc = parseWiki('<iframe src="https://evil.example"></iframe>');
		expect(doc.blocks.map((b) => b.t)).toEqual(['p']);
	});
});

describe('text for search', () => {
	const md = [
		'Intro words.',
		'',
		'## Mics',
		'',
		'Check the **battery**.',
		'',
		'### Wireless',
		'',
		'Swap the pack.',
		'',
		'#### Detail',
		'',
		'Tiny note.',
		'',
		'## Desk',
		'',
		'<details><summary>Hum</summary>',
		'',
		'Check the cable.',
		'',
		'</details>'
	].join('\n');

	it('plainText flattens everything', () => {
		const t = plainText(parseWiki(md));
		expect(t).toContain('Intro words.');
		expect(t).toContain('Check the battery.');
		expect(t).toContain('Check the cable.');
		expect(t).not.toContain('**');
	});

	it('sections cuts at h2 and h3 only', () => {
		const s = sections(parseWiki(md));
		expect(s.map((x) => x.heading)).toEqual([undefined, 'Mics', 'Wireless', 'Desk']);
		expect(s[0].text).toBe('Intro words.');
		expect(s[1].anchor).toBe('mics');
		expect(s[2].text).toContain('Tiny note.');
		expect(s[3].text).toContain('Check the cable.');
	});
});
