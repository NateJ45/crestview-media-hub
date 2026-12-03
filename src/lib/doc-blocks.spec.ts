import { describe, expect, it } from 'vitest';
import { docShape, speakerOf } from './doc-blocks';

// Placeholder words only: never a real order of worship.
const ORDER = [
	'March 1, 2026',
	'11AM Placeholder Service',
	'Pastor Sam, preaching',
	'',
	'WELCOME\tPat',
	'',
	'PREPARATION MUSIC\tA Placeholder Song\tThe Choir',
	'',
	'First line of a verse,',
	'Second line of a verse.',
	'',
	'Chorus line one,',
	'Chorus line two.',
	'1',
	'LIGHTING OF THE CANDLE -\tA Family',
	'Jordan: The words of a reading that the PDF',
	'wrapped onto a second line.',
	'Leader: Placeholder call.',
	'All: Placeholder answer.'
].join('\n');

describe('docShape', () => {
	it('draws the opening lines as the title block only for a whole document', () => {
		expect(docShape(ORDER, { lead: true }).masthead).toEqual([
			'March 1, 2026',
			'11AM Placeholder Service',
			'Pastor Sam, preaching'
		]);
		const plain = docShape(ORDER);
		expect(plain.masthead).toEqual([]);
		expect(plain.sections[0].blocks[0]).toEqual({
			type: 'stanza',
			lines: [
				{ text: 'March 1, 2026' },
				{ text: '11AM Placeholder Service' },
				{ text: 'Pastor Sam, preaching' }
			]
		});
	});

	it('starts a section at each line in capitals, with its kind, title and who leads it', () => {
		const heads = docShape(ORDER, { lead: true }).sections.map((s) => s.heading);
		expect(heads).toEqual([
			{ text: 'WELCOME', title: '', who: 'Pat', kind: 'talk' },
			{ text: 'PREPARATION MUSIC', title: 'A Placeholder Song', who: 'The Choir', kind: 'song' },
			{ text: 'LIGHTING OF THE CANDLE', title: '', who: 'A Family', kind: 'talk' }
		]);
	});

	it('keeps stanzas apart, marks the page break and keeps every word', () => {
		const music = docShape(ORDER, { lead: true }).sections[1];
		expect(music.blocks).toEqual([
			{
				type: 'stanza',
				lines: [{ text: 'First line of a verse,' }, { text: 'Second line of a verse.' }]
			},
			{ type: 'stanza', lines: [{ text: 'Chorus line one,' }, { text: 'Chorus line two.' }] },
			{ type: 'page', n: '1' }
		]);
	});

	it('joins a line a PDF wrapped mid-sentence and draws the speaker apart', () => {
		const reading = docShape(ORDER, { lead: true }).sections[2];
		expect(reading.blocks).toEqual([
			{
				type: 'stanza',
				lines: [
					{
						speaker: 'Jordan',
						text: 'The words of a reading that the PDF wrapped onto a second line.'
					},
					{ speaker: 'Leader', text: 'Placeholder call.' },
					{ speaker: 'All', text: 'Placeholder answer.' }
				]
			}
		]);
	});

	it('loses no word of the document', () => {
		const shape = docShape(ORDER, { lead: true });
		const words = (s: string) => s.split(/\s+/).filter(Boolean);
		const drawn = [
			...shape.masthead,
			...shape.sections.flatMap((s) => [
				...(s.heading ? [s.heading.text, s.heading.title, s.heading.who] : []),
				...s.blocks.flatMap((b) =>
					b.type === 'stanza'
						? b.lines.map((l) => (l.speaker ? `${l.speaker}: ${l.text}` : l.text))
						: b.type === 'page'
							? [b.n]
							: []
				)
			])
		].flatMap(words);
		// The heading's trailing dash is the only thing dropped.
		expect(drawn).toEqual(words(ORDER.replace(' -', '')));
	});

	it('keeps a table, its names row and drops columns empty in every row', () => {
		const text = 'Intro\n\tWHAT\tWHO\tWHERE\tCAMERA\n\tWelcome\tSam\tPulpit\t\n\tSong\t\tLoft';
		const [sec] = docShape(text).sections;
		expect(sec.blocks[1]).toEqual({
			type: 'table',
			head: ['WHAT', 'WHO', 'WHERE'],
			rows: [
				['Welcome', 'Sam', 'Pulpit'],
				['Song', '', 'Loft']
			],
			kinds: true
		});
	});

	it('draws a one-row table without names', () => {
		const [sec] = docShape('\tOnly\trow').sections;
		expect(sec.blocks).toEqual([
			{ type: 'table', head: [], rows: [['Only', 'row']], kinds: false }
		]);
	});
});

describe('speakerOf', () => {
	it('finds a short name before a colon, never a time or a sentence', () => {
		expect(speakerOf('People: Thanks be to God.')).toEqual({
			speaker: 'People',
			text: 'Thanks be to God.'
		});
		expect(speakerOf('11:00 Worship')).toEqual({ text: '11:00 Worship' });
		expect(speakerOf('The service begins: quietly')).toEqual({
			text: 'The service begins: quietly'
		});
	});
});
