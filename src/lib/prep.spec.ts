// Sunday prep rules: cleaning, dates, due times, the loop's ending and the ZIP. Placeholder
// names only.
import { describe, expect, it } from 'vitest';
import {
	artLate,
	cleanNeedInput,
	cleanPreachers,
	cleanSeriesInput,
	cleanSlideInput,
	cleanWho,
	defaultDue,
	endingWords,
	loopOrder,
	needsAttention,
	seriesFor,
	seriesState,
	slideLive,
	slidesEndingSoon,
	sundayOnOrAfter,
	sundaysOf,
	zipName,
	type Slide
} from './prep.js';
import { crc32, makeZip } from './zip.js';

describe('dates', () => {
	it('finds the Sunday and the default Thursday due time', () => {
		expect(sundayOnOrAfter('2026-12-04')).toBe('2026-12-06');
		expect(sundayOnOrAfter('2026-12-06')).toBe('2026-12-06');
		expect(defaultDue('2026-12-06')).toBe('2026-12-03T17:00');
	});
	it('lists the Sundays of a series', () => {
		expect(sundaysOf({ firstSunday: '2026-12-06', lastSunday: '2026-12-27' })).toHaveLength(4);
	});
});

describe('series', () => {
	const ok = { title: 'Advent', firstSunday: '2026-11-29', lastSunday: '2026-12-20' };
	it('takes first names and refuses contacts', () => {
		expect(cleanPreachers('Sam, Pat and Jordan')).toBe('Sam, Pat, Jordan');
		expect(cleanPreachers('sam@example.org')).toBeNull();
		expect(cleanPreachers('Sam 555')).toBeNull();
		expect(cleanPreachers('A, B, C, D, E')).toBeNull();
		expect(cleanSeriesInput({ ...ok, preachers: 'Sam' }).ok).toBe(true);
		expect(cleanSeriesInput({ ...ok, preachers: 'a@b.co' })).toMatchObject({
			ok: false,
			problem: 'preachers'
		});
	});
	it('checks the dates and the order', () => {
		expect(cleanSeriesInput({ ...ok, lastSunday: '2026-11-01' })).toMatchObject({
			problem: 'order'
		});
		expect(cleanSeriesInput({ ...ok, firstSunday: 'nope' })).toMatchObject({ problem: 'dates' });
		expect(cleanSeriesInput({ ...ok, title: ' ' })).toMatchObject({ problem: 'title' });
	});
	it('says where a series is and which covers a Sunday', () => {
		const s = { firstSunday: '2026-12-06', lastSunday: '2026-12-20' };
		expect(seriesState(s, '2026-12-01')).toBe('ahead');
		expect(seriesState(s, '2026-12-20')).toBe('now');
		expect(seriesState(s, '2026-12-22')).toBe('past');
		expect(seriesFor([s], '2026-12-13')).toBe(s);
		expect(seriesFor([s], '2027-01-03')).toBeUndefined();
	});
	it('calls late art a fact, only when not done', () => {
		expect(artLate({ artDue: '2026-12-01', artStatus: 'in-progress' }, '2026-12-02')).toBe(true);
		expect(artLate({ artDue: '2026-12-01', artStatus: 'done' }, '2026-12-02')).toBe(false);
		expect(artLate({ artDue: '', artStatus: 'not-started' }, '2026-12-02')).toBe(false);
	});
});

describe('what we need', () => {
	it('defaults the due time to Thursday and refuses an email as the sender', () => {
		const r = cleanNeedInput({ sunday: '2026-12-06', what: 'Slides', from: 'Preacher' });
		expect(r).toMatchObject({ ok: true, value: { dueAt: '2026-12-03T17:00', status: 'waiting' } });
		expect(cleanNeedInput({ sunday: '2026-12-06', what: 'Slides', from: 'a@b.co' })).toMatchObject({
			problem: 'who'
		});
		expect(cleanWho('Sam')).toBe('Sam');
		expect(cleanNeedInput({ sunday: '2026-12-06', what: '' })).toMatchObject({ problem: 'what' });
		expect(
			cleanNeedInput({ sunday: '2026-12-06', what: 'x', dueAt: '2026-13-40T99:00' })
		).toMatchObject({ problem: 'due' });
	});
	it('asks only for a waiting thing due within a day', () => {
		// Thursday 17:00 church time is 22:00 UTC in December.
		const due = '2026-12-03T17:00';
		const w = { status: 'waiting' as const, dueAt: due };
		expect(needsAttention(w, new Date('2026-12-02T23:00:00Z'))).toBe(true); // 23h before
		expect(needsAttention(w, new Date('2026-12-02T10:00:00Z'))).toBe(false); // 36h before
		expect(needsAttention(w, new Date('2026-12-04T10:00:00Z'))).toBe(true); // past due, still waiting
		expect(needsAttention({ ...w, status: 'in' }, new Date('2026-12-03T10:00:00Z'))).toBe(false);
		expect(needsAttention({ ...w, status: 'not-needed' }, new Date('2026-12-03T10:00:00Z'))).toBe(
			false
		);
	});
});

describe('the loop', () => {
	const slide = (o: Partial<Slide>): Slide => ({
		id: 'a',
		title: 'Welcome',
		kind: 'slide',
		media: 'm',
		noPeople: false,
		startsOn: '2026-12-01',
		endsOn: '',
		position: 1,
		seconds: 10,
		archivedAt: null,
		...o
	});
	it('drops a slide after its end date by itself', () => {
		const s = slide({ endsOn: '2026-12-10' });
		expect(slideLive(s, '2026-12-10')).toBe(true);
		expect(slideLive(s, '2026-12-11')).toBe(false);
		expect(slideLive(s, '2026-11-30')).toBe(false);
		expect(slideLive(slide({}), '2030-01-01')).toBe(true);
	});
	it('counts the slides ending this week', () => {
		const list = [
			slide({ id: '1', endsOn: '2026-12-06' }),
			slide({ id: '2', endsOn: '2026-12-10' }),
			slide({ id: '3', endsOn: '2026-12-20' }),
			slide({ id: '4' })
		];
		const n = slidesEndingSoon(list, '2026-12-04').length;
		expect(n).toBe(2);
		expect(endingWords(3)).toBe('3 slides end this week');
		expect(endingWords(1)).toBe('1 slide ends this week');
		expect(endingWords(0)).toBe('');
	});
	it('plays the countdown first, then by position', () => {
		const out = loopOrder([
			slide({ id: 'b', position: 2 }),
			slide({ id: 'c', kind: 'countdown', position: 9 }),
			slide({ id: 'a', position: 1 })
		]);
		expect(out.map((s) => s.id)).toEqual(['c', 'a', 'b']);
	});
	it('cleans a slide and keeps the seconds sane', () => {
		const r = cleanSlideInput({
			title: 'Welcome',
			media: 'media:welcome-1',
			startsOn: '2026-12-01',
			seconds: '500'
		});
		expect(r).toMatchObject({ ok: true, value: { media: 'welcome-1', seconds: 60 } });
		expect(cleanSlideInput({ title: 'x', media: '', startsOn: '2026-12-01' })).toMatchObject({
			problem: 'media'
		});
		expect(zipName(2, 'Welcome Banner!', 'jpg')).toBe('03-welcome-banner.jpg');
	});
});

describe('zip', () => {
	it('has the right CRC and a readable central directory', () => {
		expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926);
		const zip = makeZip([
			{ name: '01-a.jpg', data: new Uint8Array([1, 2, 3]) },
			{ name: '02-b.jpg', data: new Uint8Array([4, 5]) }
		]);
		const v = new DataView(zip.buffer);
		expect(v.getUint32(0, true)).toBe(0x04034b50);
		const end = zip.length - 22;
		expect(v.getUint32(end, true)).toBe(0x06054b50);
		expect(v.getUint16(end + 10, true)).toBe(2);
		expect(v.getUint32(v.getUint32(end + 16, true), true)).toBe(0x02014b50);
	});
});
