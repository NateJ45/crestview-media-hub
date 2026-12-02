// The full words of a worship document (worship-text.ts). Placeholder text only.
import { describe, expect, it } from 'vitest';
import { docParts, docxText, pdfText, readable, TEXT_LIMIT } from './worship-text';

const l = (page: number, y: number, ...segments: string[]) => ({ page, y, size: 12, segments });

describe('pdfText', () => {
	it('keeps every line in order, a tab between pieces, a gap where the page leaves one', () => {
		const text = pdfText([
			l(1, 100, 'Placeholder Church'),
			l(1, 116, 'Opening Song -', 'led by Worship Team, [Full Chancel]'),
			l(1, 132, '1. First Placeholder Song - C'),
			l(1, 180, 'Leader: Placeholder call to worship, said by one voice.'),
			l(2, 60, 'Blessing', 'Pastor Sam')
		]);
		expect(text).toBe(
			[
				'Placeholder Church',
				'Opening Song -\tled by Worship Team, [Full Chancel]',
				'1. First Placeholder Song - C',
				'',
				'Leader: Placeholder call to worship, said by one voice.',
				'',
				'Blessing\tPastor Sam'
			].join('\n')
		);
	});

	it('gives null for a page with no words or words that do not read as words', () => {
		expect(pdfText([])).toBeNull();
		expect(pdfText([l(1, 100, '3')])).toBeNull();
		// A font with no map: glyph numbers, not letters.
		expect(
			pdfText([l(1, 100, '\u0003\u0011$\u0007\u0019\u0002\u0013\u0005'.repeat(6))])
		).toBeNull();
	});

	it('caps the length', () => {
		const long = Array.from({ length: 30_000 }, (_, i) => l(1, i * 14, 'Placeholder words'));
		expect(pdfText(long)!.length).toBe(TEXT_LIMIT);
	});
});

describe('docxText', () => {
	it('keeps paragraphs, tabs and table rows, folding empty paragraphs into one gap', () => {
		const text = docxText([
			{ type: 'p', text: ' ', align: 'center' },
			{ type: 'p', text: 'November 22, 2026', align: 'center' },
			{ type: 'p', text: 'WELCOME\t\t\t\t      Sam Example', align: '' },
			{ type: 'p', text: '', align: '' },
			{ type: 'p', text: '', align: '' },
			{ type: 'p', text: 'Leader: Placeholder words.\nALL: Placeholder answer.', align: '' },
			{
				type: 'table',
				rows: [
					['WHAT', 'WHO', 'WHERE'],
					['Welcome', '', 'Center Chancel'],
					['', '', '']
				]
			}
		]);
		expect(text).toBe(
			[
				'November 22, 2026',
				'WELCOME\tSam Example',
				'',
				'Leader: Placeholder words.',
				'ALL: Placeholder answer.',
				'',
				'\tWHAT\tWHO\tWHERE',
				'\tWelcome\t\tCenter Chancel'
			].join('\n')
		);
	});

	it('gives null for a file with nothing in it', () => {
		expect(docxText([{ type: 'p', text: '', align: '' }])).toBeNull();
	});
});

describe('readable', () => {
	it('takes ordinary words with curly quotes, dashes and accents', () => {
		expect(readable('“Placeholder” words – with an é and a bullet • here.')).toBe(true);
	});
	it('refuses a few stray characters', () => {
		expect(readable('  1  ')).toBe(false);
	});
});

describe('docParts', () => {
	it('splits lines into pieces and marks gaps and capitals headings', () => {
		expect(
			docParts('CALL TO WORSHIP (From Psalm 1)\tSam\n\nLeader: Placeholder.\nALL: Answer')
		).toEqual([
			{ type: 'line', parts: ['CALL TO WORSHIP (From Psalm 1)', 'Sam'], heading: true },
			{ type: 'gap' },
			{ type: 'line', parts: ['Leader: Placeholder.'], heading: false },
			{ type: 'line', parts: ['ALL: Answer'], heading: false }
		]);
	});

	it('gathers table rows, keeping empty cells so the columns line up', () => {
		expect(docParts('Before\n\tWHAT\tWHO\tWHERE\n\tWelcome\t\tCenter\n\tSong\nAfter')).toEqual([
			{ type: 'line', parts: ['Before'], heading: false },
			{
				type: 'table',
				cols: 3,
				rows: [
					['WHAT', 'WHO', 'WHERE'],
					['Welcome', '', 'Center'],
					['Song', '', '']
				]
			},
			{ type: 'line', parts: ['After'], heading: false }
		]);
	});
});
