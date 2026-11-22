import { describe, expect, it } from 'vitest';
import { parseWiki } from '../markdown.js';
import { blocksFromDoc } from './doc.js';
import {
	freshMarkdown,
	loadMarkdown,
	readingOf,
	sameReading,
	saveMarkdown,
	savesFaithfully
} from './roundtrip.js';
import { schema } from './schema.js';

// Placeholder guide text only (never real guides). One page with every construct the wiki
// Markdown has, written in a few different styles on purpose.
const EVERYTHING = `Intro with **bold**, *italic*, _also italic_, \`code\` and a [link](https://example.com).
A second line of the same paragraph, and [a guide](/wiki/sound/sound-check).

## Before you start

### Smaller heading

#### Smallest heading

- One
- Two with **bold [link](/wiki/start)**
  - Nested one
  - Nested two
* Star list
+ Plus list

1. Turn on the desk.
2. Press the green button.
   1. A sub step
   2. Another
3. Check the lights.

> [!tip] Short title
> Something useful.

> [!warning]
> Careful with this one.

> [!fix] If there is no sound
> 1. Check the mute.
> 2. Check the cable.

> [!note]
> Just a note.

> A plain quote.

<details><summary>More about the desk</summary>

Hidden text with **bold**.

- A list inside

</details>

<details>
<summary>Second &amp; last</summary>

Inside.

</details>

| | Left | Middle | Right |
|---|:---|:---:|---:|
| Row | a | b | c |
| Two | **bold** | \`code\` | [x](/wiki/a) |

![The desk from above](/wiki/asset/abc123)
![A second picture](/wiki/asset/def456)

https://www.youtube.com/watch?v=dQw4w9WgXcQ

https://youtu.be/dQw4w9WgXcQ

\`\`\`text
code block
  indented
\`\`\`

---

Line one\\
Line two<br>Line three

Ending with a [mail link](mailto:sam@example.com) and https://example.org and ~~gone~~.`;

const blocks = (md: string) => parseWiki(md).blocks;

describe('loadMarkdown / saveMarkdown', () => {
	it('opens a page with every construct in the formatted editor', () => {
		const l = loadMarkdown(EVERYTHING);
		expect(l.problem).toBeNull();
		expect(l.safe).toBe(true);
	});

	it('saves an untouched page byte for byte', () => {
		const l = loadMarkdown(EVERYTHING);
		expect(saveMarkdown(l, l.doc)).toBe(EVERYTHING);
	});

	it('writes every block fresh without changing what readers see', () => {
		const l = loadMarkdown(EVERYTHING);
		const fresh = freshMarkdown(l.doc);
		expect(readingOf(blocks(fresh))).toEqual(readingOf(blocks(EVERYTHING)));
		expect(sameReading(blocks(EVERYTHING), blocksFromDoc(l.doc))).toBe(true);
	});

	it('keeps every other block exactly when one block is edited', () => {
		const l = loadMarkdown(EVERYTHING);
		const kids: (typeof l.doc)[] = [];
		l.doc.forEach((c) => kids.push(c));
		kids.forEach((_k, i) => {
			const doc = schema.nodes.doc.create(
				null,
				kids.map((k, j) => (j === i ? k.copy(k.content) : k))
			);
			const md = saveMarkdown(l, doc);
			expect(sameReading(blocks(md), blocks(EVERYTHING)), `block ${i}`).toBe(true);
		});
	});

	it('writes a changed paragraph in the house style and leaves the rest alone', () => {
		const md = '# Title\n\nFirst   para.\n\n* a\n* b';
		const l = loadMarkdown(md);
		const edited = schema.nodes.paragraph.create(null, schema.text('First para, changed.'));
		const kids = [l.doc.child(0), edited, l.doc.child(2)];
		const out = saveMarkdown(l, schema.nodes.doc.create(null, kids));
		expect(out).toBe('# Title\n\nFirst para, changed.\n\n* a\n* b');
	});

	it('adds blank lines around a new block', () => {
		const md = 'One.\n\nTwo.';
		const l = loadMarkdown(md);
		const added = schema.nodes.paragraph.create(null, schema.text('New'));
		const out = saveMarkdown(
			l,
			schema.nodes.doc.create(null, [l.doc.child(0), added, l.doc.child(1)])
		);
		expect(out).toBe('One.\n\nNew\n\nTwo.');
	});

	it('an empty page is one empty paragraph and saves as nothing', () => {
		const l = loadMarkdown('');
		expect(l.doc.childCount).toBe(1);
		expect(saveMarkdown(l, l.doc)).toBe('');
	});
});

describe('typed text stays text', () => {
	const typed = (text: string) =>
		schema.nodes.doc.create(null, [schema.nodes.paragraph.create(null, schema.text(text))]);

	it.each([
		'2 * 3 = 6 and a_b_c',
		'[not a link](nope) and ![nor a picture](x)',
		'<script>alert(1)</script> & &amp; &lt;',
		'# not a heading',
		'- not a list',
		'1. not a step',
		'> not a quote',
		'[!tip] not a box',
		'--- not a rule',
		'`not code` and ~~not struck~~ | not a cell',
		'https://example.com and www.example.com and sam@example.com',
		'back\\slash and trailing #'
	])('%s', (text) => {
		const doc = typed(text);
		const md = freshMarkdown(doc);
		expect(savesFaithfully(doc, md), md).toBe(true);
		expect(readingOf(parseWiki(md).blocks)).toEqual([{ t: 'p', c: [{ s: text, m: '' }] }]);
	});

	it('bold with spaces at its edges still works', () => {
		const b = schema.marks.strong.create();
		const doc = schema.nodes.doc.create(null, [
			schema.nodes.paragraph.create(null, [
				schema.text('Press'),
				schema.text(' the green ', [b]),
				schema.text('button')
			])
		]);
		const md = freshMarkdown(doc);
		expect(md).toBe('Press **the green** button');
		expect(savesFaithfully(doc, md)).toBe(true);
	});

	it('two lists of one kind side by side stay two lists', () => {
		const li = (t: string) =>
			schema.nodes.list_item.create(null, schema.nodes.paragraph.create(null, schema.text(t)));
		const ul = (t: string) => schema.nodes.bullet_list.create(null, [li(t)]);
		const doc = schema.nodes.doc.create(null, [ul('a'), ul('b')]);
		const md = freshMarkdown(doc);
		expect(parseWiki(md).blocks.filter((b) => b.t === 'list')).toHaveLength(2);
		expect(savesFaithfully(doc, md)).toBe(true);
	});

	it('a heading, steps, a box and a table built in the editor save as the dialect', () => {
		const S = schema.nodes;
		const p = (t: string) => S.paragraph.create(null, schema.text(t));
		const doc = S.doc.create(null, [
			S.heading.create({ level: 2 }, schema.text('Setup')),
			S.ordered_list.create(null, [
				S.list_item.create(null, p('Turn on')),
				S.list_item.create(null, p('Press'))
			]),
			S.callout.create({ variant: 'warning', title: null }, p('Careful')),
			S.table.create(null, [
				S.table_row.create(null, [
					S.table_header.create(null, schema.text('A')),
					S.table_header.create(null, schema.text('B'))
				]),
				S.table_row.create(null, [
					S.table_cell.create(null, schema.text('1')),
					S.table_cell.create()
				])
			])
		]);
		const md = freshMarkdown(doc);
		expect(md).toBe(
			'## Setup\n\n1. Turn on\n2. Press\n\n> [!warning]\n> Careful\n\n| A | B |\n|---|---|\n| 1 | |'
		);
		expect(parseWiki(md).blocks.map((b) => b.t)).toEqual(['heading', 'steps', 'callout', 'table']);
		expect(savesFaithfully(doc, md)).toBe(true);
	});
});
