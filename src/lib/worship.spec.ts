// The worship documents' pure parts: which Sunday and service a file is for, the run of service
// read from a placeholder Word order, the blocking chart and the cues. Placeholder content only.
import { describe, expect, it } from 'vitest';
import { readDocx } from './server/docx';
import { SAMPLE_BLOCKING, SAMPLE_ORDER, docx } from './server/docx.testutil';
import {
	classify,
	cuesFor,
	kindOf,
	parseBlocking,
	parseOrder,
	receivedLabel,
	sundayOnOrAfter,
	weekOrder,
	withoutEmptyLabel,
	type ParsedBlocking,
	type ParsedOrder
} from './worship';
import type { Setup } from './rota-types';

const WED = '2026-11-18T18:13:10Z'; // Wed Nov 18, 1:13pm in New York
const setup = {
	services: [
		{ name: 'Traditional', short: 'Trad', before: '9:30', after: '11:00' },
		{ name: 'Contemporary', short: 'Contemp', before: '11:00', after: '9:00' }
	],
	swapDate: '2026-11-29'
} as unknown as Setup;

describe('classify', () => {
	it('reads the Sunday from the yy-mm-dd file name and the service from 930 / 11 AM', () => {
		expect(
			classify({
				subject: 'Worship Documents for Sunday November 22',
				fileName: '26-11-22 CRESTVIEW 930 ORDER OF WORSHIP.docx',
				receivedAt: WED,
				setup
			})
		).toEqual({ sunday: '2026-11-22', service: 'Traditional', kind: 'order' });
		expect(
			classify({
				subject: 'x',
				fileName: '26-11-22 CRESTVIEW 11 AM Worship Order (3).pdf',
				receivedAt: WED,
				setup
			})
		).toEqual({ sunday: '2026-11-22', service: 'Contemporary', kind: 'order' });
	});

	it('maps 11 AM to Traditional from the swap date on (times swap, names do not)', () => {
		const c = classify({
			subject: 'x',
			fileName: '26-12-06 CRESTVIEW 11 AM ORDER OF WORSHIP.pdf',
			receivedAt: '2026-12-02T18:00:00Z',
			setup
		});
		expect(c.service).toBe('Traditional');
		const d = classify({
			subject: 'x',
			fileName: '26-12-06 CRESTVIEW 9 AM Worship Order.pdf',
			receivedAt: '2026-12-02T18:00:00Z',
			setup
		});
		expect(d.service).toBe('Contemporary');
	});

	it("prefers the document's own words over the clock", () => {
		const c = classify({
			subject: 'x',
			fileName: '26-12-06 11 AM ORDER OF WORSHIP.docx',
			receivedAt: '2026-11-18T18:00:00Z',
			header: ['December 6, 2026', '11:00 Traditional Worship in the Main Sanctuary'],
			setup
		});
		expect(c.service).toBe('Traditional');
	});

	it('reads the Sunday from the subject in its different spellings', () => {
		const at = '2026-10-28T17:00:00Z';
		const f = 'Blocking Chart for Traditional Worship.docx';
		expect(
			classify({ subject: 'Sunday, Nov. 1 WORSHIP DOCUMENTS', fileName: f, receivedAt: at })
		).toMatchObject({ sunday: '2026-11-01', service: 'Traditional', kind: 'blocking' });
		expect(
			classify({
				subject: 'Orders of Worship for Sunday, November 15',
				fileName: 'a.pdf',
				receivedAt: at
			}).sunday
		).toBe('2026-11-15');
		expect(
			classify({ subject: '26-10-25 SUNDAY Worship Documents', fileName: 'x.pdf', receivedAt: at })
				.sunday
		).toBe('2026-10-25');
	});

	it('uses the year that puts a December date after a late-December email', () => {
		expect(
			classify({
				subject: 'Worship for Sunday January 3',
				fileName: 'o.pdf',
				receivedAt: '2026-12-30T17:00:00Z'
			}).sunday
		).toBe('2027-01-03');
	});

	it('files Christmas Eve on its own day when one email carries two services', () => {
		const at = '2026-12-16T18:27:43Z';
		const of = (fileName: string) =>
			classify({ subject: 'Worship Documents - Dec 20 & Eve', fileName, receivedAt: at });
		expect(of('12-24-26 THURSDAY, 5PM Christmas Eve OOW.pdf')).toEqual({
			sunday: '2026-12-24',
			service: 'Traditional',
			kind: 'order'
		});
		expect(of('Blocking Chart CHRISTMAS EVE 2026.docx')).toEqual({
			sunday: '2026-12-24',
			service: 'Traditional',
			kind: 'blocking'
		});
		// The Sunday files in the same email stay on Sunday.
		expect(of('26-12-20 CONTEMPORARY 9AM Worship Order (1).pdf')).toEqual({
			sunday: '2026-12-20',
			service: 'Contemporary',
			kind: 'order'
		});
		expect(of('Blocking Chart for Traditional Worship Dec 20.docx').sunday).toBe('2026-12-20');
		expect(of('Blocking Chart.docx').sunday).toBe('2026-12-20');
	});

	it('reads a date written either way round, by which one is near the email', () => {
		const of = (fileName: string, receivedAt: string) =>
			classify({ subject: 'Worship', fileName, receivedAt }).sunday;
		expect(of('12-10-26 order.pdf', '2026-12-08T17:00:00Z')).toBe('2026-12-10');
		expect(of('26-12-06 order.pdf', '2026-12-02T17:00:00Z')).toBe('2026-12-06');
		expect(of('27-01-03 order.pdf', '2026-12-30T17:00:00Z')).toBe('2027-01-03');
	});

	it('knows the Holy Week days by name', () => {
		const of = (fileName: string) =>
			classify({ subject: 'Worship', fileName, receivedAt: '2027-03-17T17:00:00Z' }).sunday;
		expect(of('Good Friday order.pdf')).toBe('2027-03-26');
		expect(of('Maundy Thursday order.pdf')).toBe('2027-03-25');
	});

	it('falls back to the Sunday after the email', () => {
		expect(classify({ subject: 'Worship', fileName: 'notes.docx', receivedAt: WED })).toEqual({
			sunday: '2026-11-22',
			service: 'Traditional',
			kind: 'other'
		});
		expect(sundayOnOrAfter('2026-11-22')).toBe('2026-11-22');
	});
});

describe('parseOrder (placeholder Word order)', async () => {
	const blocks = (await readDocx(docx(SAMPLE_ORDER)))!;
	const order = parseOrder(blocks) as ParsedOrder;

	it('keeps the header lines above the first item', () => {
		expect(order.header).toContain('9:30 Traditional Worship in the Main Sanctuary');
		expect(order.header).toContain('Pastor Sam Example, preaching');
	});

	it('finds every heading, in order, and nothing else', () => {
		expect(order.items.map((i) => i.heading)).toEqual([
			'ON-LINE INTRO',
			'WELCOME VIDEO',
			'PREPARATION MUSIC',
			'WELCOME',
			'CALL TO WORSHIP',
			'PRAYER OF INVOCATION',
			'RESPONSE OF PRAISE',
			'ANTHEM OF PRAISE',
			'PRAYER OF CONFESSION',
			'SONG OF PRAISE',
			'SCRIPTURE AND SERMON',
			'SERMON MEDITATION',
			'PRAYERS OF THE PEOPLE',
			'HYMN OF RESPONSE',
			'BLESSING',
			'CLOSING MUSIC'
		]);
	});

	it('splits title, who, hymn number and notes', () => {
		const by = (h: string) => order.items.find((i) => i.heading === h)!;
		expect(by('PREPARATION MUSIC')).toMatchObject({
			title: 'A Placeholder Tune',
			who: 'Jordan Example',
			kind: 'song'
		});
		expect(by('SONG OF PRAISE')).toMatchObject({
			hymn: '374',
			title: 'Placeholder Hymn Of Thanks',
			who: 'Choir + All'
		});
		expect(by('CALL TO WORSHIP')).toMatchObject({ who: 'Sam Example', notes: ['From Psalm 1'] });
		expect(by('SCRIPTURE AND SERMON')).toMatchObject({
			kind: 'word',
			notes: ['Placeholder Sermon: Neighbors', 'Placeholder 1:1-5']
		});
		expect(by('SERMON MEDITATION').kind).toBe('song');
		expect(by('WELCOME')).toMatchObject({ who: 'Sam Example', title: '' });
		// liturgy lines (Leader:, ALL:) and their wrapped ends are never notes
		expect(by('PRAYER OF CONFESSION').notes).toEqual([]);
		// sung words are never notes
		expect(by('PREPARATION MUSIC').notes).toEqual([]);
	});

	it('returns null when a document has no headings', async () => {
		const b = (await readDocx(docx(['just some words', { center: 'more words' }])))!;
		expect(parseOrder(b)).toBeNull();
	});
});

describe('parseBlocking', async () => {
	const b = parseBlocking((await readDocx(docx(SAMPLE_BLOCKING)))!) as ParsedBlocking;
	it('uses the first row as column names and names the blank one Who', () => {
		expect(b.head).toEqual(['What', 'Who', 'Where', 'Details', 'Camera', 'Audio']);
		expect(b.rows[2]).toEqual([
			'Preparation Music',
			'Jordan Example',
			'Organ',
			'A Placeholder Tune',
			'',
			''
		]);
	});
	it('is null without a table', async () => {
		expect(parseBlocking((await readDocx(docx(['no table'])))!)).toBeNull();
	});
});

describe('cues and the week order', async () => {
	const order = parseOrder((await readDocx(docx(SAMPLE_ORDER)))!)!;
	const blocking = parseBlocking((await readDocx(docx(SAMPLE_BLOCKING)))!);
	const week = weekOrder('Traditional', order, blocking);
	const items = week.sections[0].items;

	it('kinds', () => {
		expect(kindOf('ANTHEM OF PRAISE')).toBe('song');
		expect(kindOf('SCRIPTURE READING')).toBe('read');
		expect(kindOf('SILENT PRAYER')).toBe('talk');
	});

	it("matches the usual order's cues, and none when nothing matches", () => {
		expect(cuesFor('Traditional', 'SCRIPTURE AND SERMON').sound).toMatch(/Pulpit mic/);
		expect(cuesFor('Traditional', 'WELCOME VIDEO')).toEqual({});
		expect(cuesFor('Traditional', 'SERMON MEDITATION')).toEqual({});
		expect(Object.keys(cuesFor('Traditional', 'ON-LINE INTRO')).sort()).toEqual(['cam', 'stream']);
	});

	it('puts "go live" on the first item only', () => {
		const live = items.filter((i) => /go live/i.test(i.cues.stream ?? ''));
		expect(live.map((i) => i.title)).toEqual(['On-line intro']);
	});

	it('keeps one item per heading, with detail, who and where from the blocking chart', () => {
		expect(items).toHaveLength(order.items.length);
		const prep = items.find((i) => i.title === 'Preparation music')!;
		expect(prep).toMatchObject({
			detail: 'A Placeholder Tune',
			who: 'Jordan Example',
			where: 'Organ'
		});
		expect(items.find((i) => i.title === 'Song of praise (374)')!.detail).toBe(
			'Placeholder Hymn Of Thanks'
		);
		expect(items.find((i) => i.title === 'Scripture and sermon')!.where).toBe('Pulpit');
		expect(items.find((i) => i.title === 'Closing music')!.where).toBe('Organ');
		// the chart's "Song of Praise" row is the anthem (same piece named), never the hymn
		expect(items.find((i) => i.title === 'Anthem of praise')!.where).toBe('Loft, Piano');
		expect(items.find((i) => i.title === 'Song of praise (374)')!.where).toBe('');
	});
});

describe('receivedLabel', () => {
	it('says the weekday within a week, the date after', () => {
		expect(receivedLabel(WED, new Date('2026-11-20T12:00:00Z'))).toBe('Wednesday 1:13pm');
		expect(receivedLabel(WED, new Date('2026-12-20T12:00:00Z'))).toBe('Nov 18, 1:13pm');
	});
});

describe('withoutEmptyLabel', () => {
	it('drops a label with nothing after it and keeps real words', () => {
		expect(withoutEmptyLabel('Scripture:')).toBe('');
		expect(withoutEmptyLabel('Scripture: ')).toBe('');
		expect(withoutEmptyLabel('Message · Scripture:')).toBe('Message');
		expect(withoutEmptyLabel('Scripture: John 3:16')).toBe('Scripture: John 3:16');
		expect(withoutEmptyLabel('Prayer of confession')).toBe('Prayer of confession');
	});
});
