// The planner's words under each item: cut from the stored text exactly as written, never
// invented, and "no words" (never an error) for anything that cannot be placed. Placeholder
// documents only.
import { describe, expect, it } from 'vitest';
import { readDocx } from './server/docx';
import { SAMPLE_BLOCKING, SAMPLE_ORDER, docx } from './server/docx.testutil';
import { readPdfLines } from './server/pdf-text';
import { pdf, SAMPLE_PDF_ORDER } from './server/pdf.testutil';
import { parseBlocking, parseOrder, parsePdfOrder, weekOrder } from './worship';
import { docxText, pdfText } from './worship-text';
import { itemWords, wordLines } from './worship-words';

const h = (...headings: string[]) => headings.map((heading) => ({ heading }));

describe('itemWords', () => {
	it('gives each item the lines between its heading and the next, as written', () => {
		const text = [
			'Placeholder Church',
			'WELCOME\tSam',
			'CALL TO WORSHIP (From Psalm 1)\tSam',
			'Leader: Placeholder words.\tALL: Placeholder answer.',
			'',
			'ALL: More placeholder answer.',
			'',
			'HYMN OF PRAISE(135) A Placeholder Hymn\tAll',
			'Verse one, line one',
			'BLESSING\tSam'
		].join('\n');
		expect(itemWords(text, h('WELCOME', 'CALL TO WORSHIP', 'HYMN OF PRAISE', 'BLESSING'))).toEqual([
			null,
			'Leader: Placeholder words.\tALL: Placeholder answer.\n\nALL: More placeholder answer.',
			'Verse one, line one',
			null
		]);
	});

	it('stops at a ruled line: what follows a rule belongs to no item', () => {
		const text = 'ANTHEM\tChoir\nSung words\n……………………\nREMINDER: placeholder notice.';
		expect(itemWords(text, h('ANTHEM'))).toEqual(['Sung words']);
	});

	it('leaves an item whose heading is not in the text with no words, and keeps the rest', () => {
		const text = 'WELCOME\nHello\nANTHEM\nSung words\nBLESSING\nGo in peace';
		expect(itemWords(text, h('WELCOME', 'OFFERING', 'ANTHEM', 'BLESSING'))).toEqual([
			'Hello',
			null,
			'Sung words',
			'Go in peace'
		]);
	});

	it('does not take a longer heading for a shorter one', () => {
		const text = 'SONG OF PRAISE\nFirst words\nSONG\nSecond words';
		expect(itemWords(text, h('SONG OF PRAISE', 'SONG'))).toEqual(['First words', 'Second words']);
		// Nor a line of running words that happens to start with the item's name.
		expect(itemWords('Welcome to everyone here today\nWelcome\nHello', h('WELCOME'))).toEqual([
			'Hello'
		]);
	});

	it('picks the places that let the most items be found', () => {
		// "PRAYER" is also the last line: taking that one for the first item would lose the rest.
		const text = 'PRAYER\nOne\nANTHEM\nTwo\nBLESSING\nThree\nPRAYER\nFour';
		expect(itemWords(text, h('PRAYER', 'ANTHEM', 'BLESSING'))).toEqual([
			'One',
			'Two',
			'Three\nPRAYER\nFour'
		]);
		// The same heading twice is two items, each with its own words.
		expect(itemWords('SONG\nOne\nSONG\nTwo', h('SONG', 'SONG'))).toEqual(['One', 'Two']);
	});

	it('matches a heading written in another case only when the line stops there', () => {
		const text =
			'Opening Song -\tled by Worship Team\n1. First Placeholder Song - C\nBlessing -\tSam';
		expect(itemWords(text, h('OPENING SONG', 'BLESSING'))).toEqual([
			'1. First Placeholder Song - C',
			null
		]);
	});

	it('finds a heading inside a line only for an order the AI reader read', () => {
		const text = 'Now the Anthem by the choir\nSung words\nThen the Blessing\nGo in peace';
		expect(itemWords(text, h('Anthem', 'Blessing'))).toEqual([null, null]);
		expect(itemWords(text, h('Anthem', 'Blessing'), true)).toEqual(['Sung words', 'Go in peace']);
	});

	it('keeps a table row as the stored text has it', () => {
		const text = 'READING\n\tWho\tWhere\n\tSam\tPulpit\nBLESSING';
		expect(itemWords(text, h('READING', 'BLESSING'))[0]).toBe('\tWho\tWhere\n\tSam\tPulpit');
	});

	it('never throws: no text, no items or a broken item give no words', () => {
		expect(itemWords(null, h('WELCOME'))).toEqual([null]);
		expect(itemWords('WELCOME\nHello', [])).toEqual([]);
		expect(itemWords('', h('WELCOME'))).toEqual([null]);
		const broken = [{ heading: undefined as unknown as string }, { heading: 'WELCOME' }];
		expect(itemWords('WELCOME\nHello', broken)).toEqual([null, 'Hello']);
	});

	it('counts lines of words, gaps left out', () => {
		expect(wordLines('One\n\nTwo')).toBe(2);
		expect(wordLines(undefined)).toBe(0);
	});
});

describe('words from the placeholder documents', () => {
	it('a Word order: liturgy, sung words and sermon lines sit under their items', async () => {
		const blocks = (await readDocx(docx(SAMPLE_ORDER)))!;
		const order = parseOrder(blocks)!;
		const words = itemWords(docxText(blocks), order.items);
		const of = (heading: string) => words[order.items.findIndex((i) => i.heading === heading)];
		expect(of('PREPARATION MUSIC')).toBe('Words to be sung, line one');
		expect(of('CALL TO WORSHIP')).toBe(
			'Leader: Placeholder words.\tALL: Placeholder answer.\nALL: More placeholder answer.'
		);
		expect(of('PRAYER OF INVOCATION')).toBeNull();
		expect(of('PRAYER OF CONFESSION')).toBe('Leader:\tPlaceholder.\nafraid.”');
		expect(of('SCRIPTURE AND SERMON')).toBe('Placeholder Sermon: Neighbors\nPlaceholder 1:1-5');
		// The reminder under the dotted rule is not the closing music's.
		expect(of('CLOSING MUSIC')).toBeNull();
		expect(words.join('\n')).not.toMatch(/REMINDER/);
	});

	it('a PDF order: numbered songs and verse orders sit under their items', async () => {
		const lines = (await readPdfLines(pdf(SAMPLE_PDF_ORDER)))!;
		const order = parsePdfOrder(lines)!;
		const words = itemWords(pdfText(lines), order.items);
		const of = (heading: string) => words[order.items.findIndex((i) => i.heading === heading)];
		expect(of('OPENING SONG')).toBe('1. First Placeholder Song - C\n○ Verse 1, Chorus');
		expect(of('SONGS OF WORSHIP')).toMatch(
			/^2\. Second Placeholder Song - D\n\n?3\. Third Placeholder Song- Ab$/
		);
		expect(of('SERMON')).toBeNull();
		expect(of('BLESSING')).toBeNull();
	});

	it('the week order carries the words and the blocking chart row for an item', async () => {
		const blocks = (await readDocx(docx(SAMPLE_ORDER)))!;
		const order = parseOrder(blocks)!;
		const blocking = parseBlocking((await readDocx(docx(SAMPLE_BLOCKING)))!);
		const items = weekOrder('Traditional', order, blocking, undefined, docxText(blocks)).sections[0]
			.items;
		const prep = items.find((i) => i.title === 'Preparation music')!;
		expect(prep.words).toBe('Words to be sung, line one');
		expect(prep.chart).toEqual([
			{ label: 'Who', value: 'Jordan Example' },
			{ label: 'Where', value: 'Organ' },
			{ label: 'Details', value: 'A Placeholder Tune' }
		]);
		// No words and no row: neither key is there at all.
		const invocation = items.find((i) => i.title === 'Prayer of invocation')!;
		expect('words' in invocation).toBe(false);
		expect('chart' in invocation).toBe(false);
		// Without the text the order still builds, with no words anywhere.
		const bare = weekOrder('Traditional', order, blocking).sections[0].items;
		expect(bare.some((i) => i.words)).toBe(false);
	});
});
