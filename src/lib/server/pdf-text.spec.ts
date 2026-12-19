import { describe, expect, it } from 'vitest';
import { parsePdfOrder, parseTraditionalPdf, weekOrder, type PdfLine } from '#lib/worship.js';
import { readPdfLines } from './pdf-text';
import { pdf, plainFontPdf, SAMPLE_PDF_ORDER } from './pdf.testutil';
import { pdfText } from '#lib/worship-text.js';

describe('readPdfLines', () => {
	it('reads lines top to bottom and splits them at wide gaps, a tab of spaces included', async () => {
		const lines = (await readPdfLines(pdf(SAMPLE_PDF_ORDER)))!;
		expect(lines).not.toBeNull();
		const text = lines.map((l) => l.segments);
		expect(text[0]).toEqual(['Placeholder Church']);
		expect(text).toContainEqual(['Opening Song -', 'led by Worship Team, [Full Chancel]']);
		expect(text).toContainEqual([
			'Sermon - -Placeholder Title: Book 1:1-5',
			'Pastor Pat [Center Chancel]'
		]);
		const song = lines.find((l) => l.segments[0].startsWith('1.'))!;
		expect(Math.round(song.x)).toBe(72);
		expect(Math.round(song.size)).toBe(12);
		expect(lines.at(-1)!.segments).toEqual(['Worship Team: Sam, Pat, Jordan']);
	});

	it('reads an uncompressed content stream too', async () => {
		const lines = await readPdfLines(pdf(SAMPLE_PDF_ORDER.slice(0, 3), { flate: false }));
		expect(lines?.map((l) => l.segments[0])).toEqual([
			'Placeholder Church',
			'Nov 22, 2026 | Contemporary Worship at 11',
			'Pastor Sam & Pastor Pat'
		]);
	});

	it('reads a PDF whose objects are packed in an object stream, with no trailer (Word, Save as PDF)', async () => {
		const packed = pdf(SAMPLE_PDF_ORDER, { packed: true });
		const raw = new TextDecoder('latin1').decode(packed);
		expect(raw).not.toContain('trailer');
		expect(raw).not.toContain('/Type /Page');
		const lines = (await readPdfLines(packed))!;
		expect(lines.map((l) => l.segments)).toEqual(
			(await readPdfLines(pdf(SAMPLE_PDF_ORDER)))!.map((l) => l.segments)
		);
		expect(parsePdfOrder(lines)?.items).toHaveLength(7);
	});

	it('reads a plain font with no ToUnicode map as Windows text, with its renamed glyphs', async () => {
		const lines = await readPdfLines(
			plainFontPdf([
				'CALL TO WORSHIP',
				'\x93Placeholder words\x94 \x96 said together',
				'\x01 First point'
			])
		);
		expect(lines?.map((l) => l.segments.join(' '))).toEqual([
			'CALL TO WORSHIP',
			'\u201cPlaceholder words\u201d \u2013 said together',
			'\u2022 First point'
		]);
	});

	it('gives no words for a page that is only a picture (a scan)', async () => {
		const lines = await readPdfLines(pdf([]));
		expect(lines).toEqual([]);
		expect(pdfText(lines!)).toBeNull();
	});

	it('gives null for anything it cannot read, never throws', async () => {
		const enc = new TextEncoder();
		expect(await readPdfLines(enc.encode('%PDF-1.4 placeholder'))).toBeNull();
		expect(await readPdfLines(enc.encode('not a pdf'))).toBeNull();
		const encrypted = new TextDecoder('latin1')
			.decode(pdf(SAMPLE_PDF_ORDER))
			.replace('/Root 1 0 R', '/Root 1 0 R /Encrypt 9 0 R');
		expect(await readPdfLines(Uint8Array.from(encrypted, (c) => c.charCodeAt(0)))).toBeNull();
		const broken = pdf(SAMPLE_PDF_ORDER);
		broken.fill(0x41, 400, 460); // spoil the compressed content stream
		expect(await readPdfLines(broken)).toBeNull();
	});
});

const line = (x: number, ...segments: string[]): PdfLine => ({ x, size: 12, segments });

describe('parsePdfOrder', () => {
	it('reads the Contemporary run of service from the PDF', async () => {
		const order = parsePdfOrder((await readPdfLines(pdf(SAMPLE_PDF_ORDER)))!)!;
		expect(order.header).toEqual([
			'Placeholder Church',
			'Nov 22, 2026 | Contemporary Worship at 11',
			'Pastor Sam & Pastor Pat'
		]);
		expect(order.items.map((i) => [i.heading, i.title, i.who, i.where])).toEqual([
			['WELCOME VIDEO', '', '', 'On screens'],
			['OPENING SONG', 'First Placeholder Song', 'Worship Team', 'Full Chancel'],
			['OPENING SCRIPTURE & PRAYER', '', 'Pastor Sam', 'Down Center Aisle'],
			[
				'SONGS OF WORSHIP',
				'Second Placeholder Song · Third Placeholder Song',
				'Worship Team',
				'Full Chancel'
			],
			['SERMON', 'Placeholder Title: Book 1:1-5', 'Pastor Pat', 'Center Chancel'],
			['SERMON MEDITATION', 'Quiet instrumental', 'Jordan', 'Right Chancel'],
			['BLESSING', '', 'Pastor Sam', 'Down Center Aisle']
		]);
		// Verse orders, small print and the footer after the dotted rule are left out.
		const all = JSON.stringify(order);
		expect(all).not.toMatch(/Verse 1|REMINDER|Worship Team: Sam/);
		expect(order.items.map((i) => i.kind)).toEqual([
			'talk',
			'song',
			'read',
			'song',
			'word',
			'song',
			'talk'
		]);
	});

	it('takes a song named on the item line and drops its key', () => {
		const order = parsePdfOrder([
			line(54, 'Opening Song - Placeholder Song - D', 'led by Worship Team, [Full Chancel]'),
			line(54, 'Opening Scripture & Prayer', 'Pastor Sam [Down Center Aisle]'),
			line(54, 'Communion Preparation + Participation', 'Pastors [Down Center Aisle]'),
			line(54, 'Blessing -', 'Pastor Sam [Down Center Aisle]'),
			line(54, 'Townhall after the service')
		])!;
		expect(order.items[0].title).toBe('Placeholder Song');
		expect(order.items.map((i) => i.heading)).toEqual([
			'OPENING SONG',
			'OPENING SCRIPTURE & PRAYER',
			'COMMUNION PREPARATION + PARTICIPATION',
			'BLESSING',
			'TOWNHALL AFTER THE SERVICE'
		]);
	});

	it('gives null when too few items are found; a line that is no item is left out, not fatal', () => {
		const good = [
			line(54, 'Welcome Video'),
			line(54, 'Opening Song -', 'led by Worship Team'),
			line(54, 'Sermon - Placeholder', 'Pastor Pat'),
			line(54, 'Blessing -', 'Pastor Sam')
		];
		expect(parsePdfOrder(good)).not.toBeNull();
		expect(parsePdfOrder(good.slice(0, 3))).toBeNull();
		// A traditional-style page: liturgy at the margin is not an item name.
		expect(
			parsePdfOrder([...good, line(54, 'Leader: Give praise to the Lord, proclaim')])
		).toMatchObject({ items: { length: 4 }, unplaced: 1 });
		expect(parsePdfOrder([...good, line(54, '1. A numbered line at the margin')])).toMatchObject({
			items: { length: 4 },
			unplaced: 1
		});
		expect(parsePdfOrder([])).toBeNull();
	});

	it("puts the order's own [where] in the run of service and matches the usual cues", () => {
		const order = parsePdfOrder([
			line(54, 'Welcome Video', '[On screens]'),
			line(54, 'Opening Song -', 'led by Worship Team, [Full Chancel]'),
			line(54, 'Sermon - Placeholder', 'Pastor Pat [Center Chancel]'),
			line(54, 'Sermon Meditation - Quiet instrumental', 'Jordan [Right Chancel]'),
			line(54, 'Blessing -', 'Pastor Sam')
		])!;
		const items = weekOrder('Contemporary', order).sections[0].items;
		expect(items.map((i) => [i.title, i.where])).toEqual([
			['Welcome video', 'On screens'],
			['Opening song', 'Full Chancel'],
			['Sermon', 'Center Chancel'],
			['Sermon meditation', 'Right Chancel'],
			['Blessing', '']
		]);
		expect(Object.keys(items[2].cues).length).toBeGreaterThan(0);
		// The meditation is not the sermon: no sermon cues on it.
		expect(items[3].cues).toEqual({});
	});
});

describe('format drift (placeholder text only)', () => {
	const head = [
		line(54, 'Welcome Video', '[On screens]'),
		line(54, 'Opening Song -', 'led by Worship Team, [Full Chancel]'),
		line(54, 'Prayer of Reflection', 'Pat [Right Chancel]')
	];
	const tail = [
		line(54, 'Sermon - Placeholder Title: Book 1', 'Pastor Sam [Center Chancel]'),
		line(54, 'Blessing -', 'Pastor Sam')
	];

	it('skips a prayer printed at the margin under its item instead of dropping the week', () => {
		const order = parsePdfOrder([
			...head,
			line(90, 'Placeholder prayer words, said together by all of us and'),
			line(54, 'continued on a second line at the margin.'),
			line(54, '(pause for silence)... and the last words of it.'),
			line(90, 'Placeholder Lord prayer line one.'),
			...tail
		])!;
		expect(order.items.map((i) => i.heading)).toEqual([
			'WELCOME VIDEO',
			'OPENING SONG',
			'PRAYER OF REFLECTION',
			'SERMON',
			'BLESSING'
		]);
		expect(order.items[2].notes).toEqual([]);
	});

	it('keeps the items that read when a line cannot be placed, and counts what it left out', () => {
		const spoken = parsePdfOrder([
			...head,
			line(54, 'Leader: Placeholder call'),
			line(54, 'Thanks Be To God'),
			line(72, 'A line under the spoken part'),
			...tail
		])!;
		// The response after "Leader:" is short and capitalised like an item name, but it has no
		// dash and nobody at the right edge: it is never taken for an item.
		expect(spoken.items.map((i) => i.heading)).toEqual([
			'WELCOME VIDEO',
			'OPENING SONG',
			'PRAYER OF REFLECTION',
			'SERMON',
			'BLESSING'
		]);
		expect(spoken.unplaced).toBe(2);
		// Nothing under the unplaced lines is hung on the item above them.
		expect(spoken.items[2].notes).toEqual([]);

		const numbered = parsePdfOrder([...head, line(54, '1. Placeholder'), ...tail])!;
		expect(numbered.items).toHaveLength(5);
		expect(numbered.unplaced).toBe(1);

		const long = parsePdfOrder([
			...head,
			line(
				54,
				'Announcements',
				'a very long placeholder line at the right edge that is no name at all, more words'
			),
			...tail
		])!;
		expect(long.items.map((i) => i.heading)).not.toContain('ANNOUNCEMENTS');
		expect(long.unplaced).toBe(1);
	});

	it('says nothing about unplaced lines when every line was placed', () => {
		expect(parsePdfOrder([...head, ...tail])!.unplaced).toBeUndefined();
	});

	it('is still not an order with fewer than four items (a liturgy sheet)', () => {
		expect(
			parsePdfOrder([
				line(54, 'Lighting of the Advent Candle'),
				line(54, 'Leader: Placeholder call'),
				line(54, 'All: Placeholder answer'),
				line(54, 'Leader: Placeholder call two')
			])
		).toBeNull();
	});

	it('reads a Traditional order that came only as a PDF, leaving words to be said out', () => {
		const t = (x: number, ...s: string[]): PdfLine => ({ x, size: 14, segments: s });
		const order = parseTraditionalPdf([
			t(250, 'December 6, 2026'),
			t(165, '11AM Traditional Worship'),
			t(72, 'WELCOME', 'Pastor Sam'),
			t(72, 'CALL TO WORSHIP (From Psalm 1)', 'Pastor Sam'),
			t(72, 'Leader:', 'Placeholder call'),
			t(72, 'ALL:', 'Placeholder answer'),
			t(72, 'RESPONSE OF PRAISE(126)', 'Placeholder Hymn', 'Choir + ALL'),
			t(170, 'Placeholder sung words one,'),
			t(72, 'HYMN OF PRAISE(135) Placeholder Hymn Two Choir + All'),
			t(72, 'LIGHTING OF THE ADVENT CANDLE - (walk up)', 'Pat'),
			t(72, 'and a wrapped reading line at the margin'),
			t(534, '1'),
			t(72, 'BLESSING', 'Pastor Sam')
		])!;
		expect(order.items.map((i) => [i.heading, i.title, i.who, i.hymn])).toEqual([
			['WELCOME', '', 'Pastor Sam', null],
			['CALL TO WORSHIP', '', 'Pastor Sam', null],
			['RESPONSE OF PRAISE', 'Placeholder Hymn', 'Choir + ALL', '126'],
			['HYMN OF PRAISE', 'Placeholder Hymn Two', 'Choir + All', '135'],
			['LIGHTING OF THE ADVENT CANDLE', '', 'Pat', null],
			['BLESSING', '', 'Pastor Sam', null]
		]);
		expect(order.items[4].notes).toEqual(['walk up']);
	});

	it('reads a heading with its title on the same line as its own item', () => {
		const t = (x: number, ...s: string[]): PdfLine => ({ x, size: 14, segments: s });
		const order = parseTraditionalPdf([
			t(250, 'December 24, 2026'),
			t(72, 'PRESERVICE MUSIC', 'In the Entrance/Hall'),
			t(90, '- 4:05-4:40 - Placeholder Players'),
			t(72, 'SONG OF PREPARATION - Placeholder Carol', 'Choir'),
			t(72, 'LITANY', 'Pastor Sam'),
			t(72, 'Leader:', 'Placeholder call'),
			t(72, 'ALL:', 'Placeholder answer'),
			t(72, 'HYMN OF PRAISE (173) -', 'O Placeholder Hymn', 'standing, ALL'),
			t(170, 'Placeholder sung words,'),
			t(72, 'CANDLE LIGHTING', 'Pat'),
			t(72, 'Reader 1: Placeholder words at the margin'),
			t(72, 'that go on. And on, over lines'),
			t(72, 'Reader 2:'),
			t(72, 'More placeholder words'),
			t(72, 'LESSON 1 FROM THE OLD TESTAMENT - Isaiah 1:2-3', 'Pastor Sam'),
			t(72, 'CAROL 1(162) -', 'The Placeholder Carol, vs 1, 2', 'seated, ALL'),
			t(90, '- LED BY JORDAN'),
			t(72, 'PRAYERS', 'Pastor Sam'),
			t(72, 'HYMN OF RESPONSE(155) O Little Placeholder', 'ALL'),
			t(72, 'QUIET PLACEHOLDER BY CANDLELIGHT (164)', 'standing, Organ + ALL')
		])!;
		expect(order.items.map((i) => [i.heading, i.kind, i.title, i.who, i.hymn])).toEqual([
			['PRESERVICE MUSIC', 'song', '', '', null],
			['SONG OF PREPARATION', 'song', 'Placeholder Carol', 'Choir', null],
			['LITANY', 'talk', '', 'Pastor Sam', null],
			['HYMN OF PRAISE', 'song', 'O Placeholder Hymn', 'standing, ALL', '173'],
			['CANDLE LIGHTING', 'talk', '', 'Pat', null],
			['LESSON 1 FROM THE OLD TESTAMENT', 'read', 'Isaiah 1:2-3', 'Pastor Sam', null],
			['CAROL 1', 'song', 'The Placeholder Carol, vs 1, 2', 'seated, ALL', '162'],
			['PRAYERS', 'talk', '', 'Pastor Sam', null],
			['HYMN OF RESPONSE', 'song', 'O Little Placeholder', 'ALL', '155'],
			['QUIET PLACEHOLDER BY CANDLELIGHT', 'song', '', 'standing, Organ + ALL', '164']
		]);
		// No reader's name or spoken line is a note, and nothing is left over.
		expect(order.items.flatMap((i) => i.notes)).toEqual([]);
		expect(order.left).toBeUndefined();
		expect(order.items[0]).toMatchObject({
			where: 'In the Entrance/Hall',
			directions: ['4:05-4:40 - Placeholder Players']
		});
		expect(order.items[6].directions).toEqual(['LED BY JORDAN']);
	});

	it('does not take the document title, a date or a notice with a dash for an item', () => {
		const t = (x: number, ...s: string[]): PdfLine => ({ x, size: 14, segments: s });
		const order = parseTraditionalPdf([
			t(72, 'ORDER OF WORSHIP - Placeholder Church'),
			t(72, 'THE FOURTH SUNDAY OF ADVENT - December 20, 2026'),
			t(72, 'WELCOME', 'Sam'),
			t(72, 'NOTE - Please silence phones'),
			t(72, 'CALL TO WORSHIP - Psalm 1', 'Sam'),
			t(72, 'SERMON - A Placeholder', 'Sam'),
			t(72, 'BLESSING', 'Sam')
		])!;
		expect(order.header).toHaveLength(2);
		expect(order.items.map((i) => [i.heading, i.title])).toEqual([
			['WELCOME', ''],
			['CALL TO WORSHIP', 'Psalm 1'],
			['SERMON', 'A Placeholder'],
			['BLESSING', '']
		]);
	});

	it('hands back a line in capitals after spoken words that it cannot read', () => {
		const t = (x: number, ...s: string[]): PdfLine => ({ x, size: 14, segments: s });
		const order = parseTraditionalPdf([
			t(72, 'WELCOME', 'Sam'),
			t(72, 'LITANY', 'Sam'),
			t(72, 'Leader:', 'Placeholder call'),
			t(72, 'SPECIAL MOMENT OF THANKS: 10%'),
			t(72, 'SERMON', 'Sam'),
			t(72, 'BLESSING', 'Sam')
		])!;
		expect(order.items).toHaveLength(4);
		expect(order.left).toEqual(['SPECIAL MOMENT OF THANKS: 10%']);
	});

	it('keeps a Contemporary reading one item, with its reference and not its speakers', () => {
		const order = parsePdfOrder([
			line(54, 'Welcome Video'),
			line(54, 'Responsive Reading', 'Pastor Sam + Congregation'),
			line(54, 'Luke 1:1-2'),
			line(54, 'Pastor'),
			line(54, '“Placeholder words of a reading'),
			line(54, 'Congregation'),
			line(54, 'Placeholder answer. And more'),
			line(54, 'Sermon - A Placeholder', 'Pastor Sam'),
			line(54, 'Blessing -', 'Pastor Sam')
		])!;
		expect(order.items.map((i) => i.heading)).toEqual([
			'WELCOME VIDEO',
			'RESPONSIVE READING',
			'SERMON',
			'BLESSING'
		]);
		expect(order.items[1].notes).toEqual(['Luke 1:1-2']);
		expect(order.left).toBeUndefined();
	});

	it('does not take a liturgy sheet with too few headings for an order', () => {
		const t = (x: number, ...s: string[]): PdfLine => ({ x, size: 14, segments: s });
		expect(
			parseTraditionalPdf([
				t(250, 'Advent Candle Liturgy'),
				t(72, 'LIGHTING OF THE ADVENT CANDLE', 'Pat'),
				t(72, 'Pat: Placeholder words said by one person.')
			])
		).toBeNull();
	});
});
