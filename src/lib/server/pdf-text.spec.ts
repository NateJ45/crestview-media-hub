import { describe, expect, it } from 'vitest';
import { parsePdfOrder, weekOrder, type PdfLine } from '#lib/worship.js';
import { readPdfLines } from './pdf-text';
import { pdf, SAMPLE_PDF_ORDER } from './pdf.testutil';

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

	it('gives null when any item line does not read as one, or too few are found', () => {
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
		).toBeNull();
		expect(parsePdfOrder([...good, line(54, '1. A numbered line at the margin')])).toBeNull();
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
