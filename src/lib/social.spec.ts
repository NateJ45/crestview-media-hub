// The social desk's pure rules: weeks, moves, the week's mix, carry-over and the calm
// "Posted this week" line. Placeholder content only.
import { describe, expect, it } from 'vitest';
import {
	FORMATS,
	SAFE_WORDS,
	carried,
	canCarry,
	cleanNewPost,
	cleanPostEdit,
	moveCheck,
	postedLine,
	postedThisWeek,
	safeReason,
	shootBrief,
	shootKindFor,
	shotListFor,
	ticksWords,
	weekDays,
	weekFrom,
	weekMix,
	weekOf,
	weekWords
} from './social';

describe('weeks', () => {
	it('runs Monday to Sunday', () => {
		expect(weekOf('2026-12-02')).toBe('2026-11-30'); // a Wednesday
		expect(weekOf('2026-11-30')).toBe('2026-11-30'); // the Monday itself
		expect(weekOf('2026-12-06')).toBe('2026-11-30'); // the Sunday ends it
		expect(weekDays('2026-11-30')).toEqual([
			'2026-11-30',
			'2026-12-01',
			'2026-12-02',
			'2026-12-03',
			'2026-12-04',
			'2026-12-05',
			'2026-12-06'
		]);
	});
	it('falls back to this week for a missing or broken address', () => {
		expect(weekFrom(null, '2026-12-02')).toBe('2026-11-30');
		expect(weekFrom('nonsense', '2026-12-02')).toBe('2026-11-30');
		expect(weekFrom('2026-12-10', '2026-12-02')).toBe('2026-12-07');
	});
	it('says the week in words, across a month too', () => {
		expect(weekWords('2026-12-07')).toBe('December 7 to 13');
		expect(weekWords('2026-11-30')).toBe('November 30 to December 6');
	});
});

describe('a new idea', () => {
	it('needs a name and a format, and a day inside the week', () => {
		const week = '2026-11-30';
		expect(cleanNewPost({ title: ' ', format: 'clip' }, week)).toEqual({
			ok: false,
			problem: 'title'
		});
		expect(cleanNewPost({ title: 'Clip', format: 'tiktok' }, week)).toMatchObject({
			problem: 'format'
		});
		expect(cleanNewPost({ title: 'Clip', format: 'clip', day: '2026-12-07' }, week)).toMatchObject({
			problem: 'day'
		});
		expect(cleanNewPost({ title: '  Sermon  clip ', format: 'clip', day: '' }, week)).toEqual({
			ok: true,
			value: { title: 'Sermon clip', format: 'clip', platform: 'both', day: null }
		});
	});
	it('keeps media ids in order without repeats, and refuses odd ones', () => {
		const r = cleanPostEdit(
			{ title: 'Photos', format: 'photo-dump', media: ['b-1', 'a-2', 'b-1', '../x', ''] },
			'2026-11-30'
		);
		expect(r.ok && r.value.media).toEqual(['b-1', 'a-2']);
	});
});

describe('moves', () => {
	const vol = { manage: false, safe: true };
	const lead = { manage: true, safe: true };
	it('go one step at a time', () => {
		expect(moveCheck('idea', 'making', vol)).toBeNull();
		expect(moveCheck('idea', 'ready', vol)).toBe('not-allowed');
		expect(moveCheck('making', 'idea', vol)).toBeNull();
		expect(moveCheck('idea', 'idea', vol)).toBe('same');
	});
	it('only the Creative leader or a coordinator marks Posted, or takes it back', () => {
		expect(moveCheck('ready', 'posted', vol)).toBe('manage-only');
		expect(moveCheck('ready', 'posted', lead)).toBeNull();
		expect(moveCheck('posted', 'ready', vol)).toBe('manage-only');
		expect(moveCheck('posted', 'ready', lead)).toBeNull();
	});
	it('refuses Ready and Posted while something is not cleared, but never refuses going back', () => {
		expect(moveCheck('making', 'ready', { manage: true, safe: false })).toBe('not-safe');
		expect(moveCheck('ready', 'posted', { manage: true, safe: false })).toBe('not-safe');
		expect(moveCheck('ready', 'making', { manage: false, safe: false })).toBeNull();
	});
});

describe('the week at a glance', () => {
	it('says yes or not yet, and not yet is never red', () => {
		expect(postedThisWeek([{ state: 'ready' }, { state: 'idea' }])).toBe(false);
		expect(postedThisWeek([{ state: 'posted' }])).toBe(true);
		expect(postedLine(false)).toEqual({ tone: 'neutral', words: 'Posted this week: not yet' });
		expect(postedLine(true).tone).toBe('ok');
		expect(JSON.stringify(postedLine(false))).not.toMatch(/bad|red|streak|missed|late/i);
	});
	it('counts the mix beside a usual week, with no names', () => {
		const mix = weekMix([{ format: 'clip' }, { format: 'clip' }, { format: 'other' }]);
		expect(mix.find((m) => m.key === 'clip')).toEqual({
			key: 'clip',
			label: 'Vertical clip',
			planned: 2,
			usual: 3
		});
		expect(mix.find((m) => m.key === 'other')?.planned).toBe(1);
		expect(mix.length).toBe(FORMATS.length);
	});
	it('counts the checklist in words', () => {
		expect(ticksWords(['a', 'z'], [{ id: 'a' }, { id: 'b' }])).toEqual({
			done: 1,
			total: 2,
			words: '1 of 2 checked'
		});
		expect(ticksWords([], [])).toBeNull();
	});
});

describe('carry-over', () => {
	it('moves an unposted card to the same weekday next week and remembers where it began', () => {
		expect(canCarry({ state: 'making' })).toBe(true);
		expect(canCarry({ state: 'posted' })).toBe(false);
		expect(carried({ week: '2026-11-30', day: '2026-12-03', carriedFrom: null })).toEqual({
			week: '2026-12-07',
			day: '2026-12-10',
			carriedFrom: '2026-11-30'
		});
		// Carried twice: it still remembers the first week.
		expect(carried({ week: '2026-12-07', day: null, carriedFrom: '2026-11-30' })).toEqual({
			week: '2026-12-14',
			day: null,
			carriedFrom: '2026-11-30'
		});
	});
});

describe('safe to post', () => {
	const ok = {
		status: 'active' as const,
		alt: 'A picture',
		releaseOnFile: true,
		releaseBy: 'Pat',
		held: false
	};
	it('names the first thing to fix, and never a person', () => {
		expect(safeReason(ok)).toBeNull();
		expect(safeReason(null)).toBe('missing');
		expect(safeReason({ ...ok, releaseOnFile: false })).toBe('release');
		expect(safeReason({ ...ok, releaseBy: ' ' })).toBe('approver');
		expect(safeReason({ ...ok, held: true })).toBe('hold');
		expect(safeReason({ ...ok, status: 'archived' })).toBe('archived');
		expect(Object.values(SAFE_WORDS).join(' ')).not.toMatch(/under 18|minor|child/i);
	});
});

describe('day words', () => {
	it('reads weekday then date', async () => {
		const { dayWords } = await import('./social');
		expect(dayWords('2026-12-01')).toBe('Tue 1');
		expect(dayWords('2026-12-06')).toBe('Sun 6');
	});
});

describe("the preacher's OK on a clip post", () => {
	it('stops a clip post reaching Ready or Posted until the OK is given', () => {
		const lead = { manage: true, safe: true };
		expect(moveCheck('making', 'ready', { ...lead, clipOk: false })).toBe('needs-ok');
		expect(moveCheck('ready', 'posted', { ...lead, clipOk: false })).toBe('needs-ok');
		expect(moveCheck('making', 'ready', { ...lead, clipOk: true })).toBeNull();
		// Not a clip (or the option left out): nothing changes.
		expect(moveCheck('making', 'ready', lead)).toBeNull();
		// Going back is never stopped by the OK.
		expect(moveCheck('ready', 'making', { ...lead, clipOk: false })).toBeNull();
		expect(moveCheck('idea', 'making', { ...lead, clipOk: false })).toBeNull();
	});
	it('says it calmly', async () => {
		const { MOVE_WORDS } = await import('./social');
		expect(MOVE_WORDS['needs-ok']).toBe(
			"This clip needs the preacher's OK before it can be ready."
		);
	});
});

describe('shot lists', () => {
	it('has a list for every format and falls back to a general one', () => {
		for (const f of FORMATS) expect(shotListFor(f.key).length, f.key).toBeGreaterThan(1);
		expect(shotListFor('nonsense')).toEqual(shotListFor('other'));
	});
	it('carries the lines from the plan for clips, photo dumps and tips', () => {
		expect(shotListFor('clip').join(' ')).toMatch(/vertical/i);
		expect(shotListFor('clip').join(' ')).toMatch(/crowd/i);
		expect(shotListFor('photo-dump').join(' ')).toMatch(/release/i);
		expect(shotListFor('event').join(' ')).toMatch(/gridlines/i);
	});
	it('hands out a copy, so nothing edits the list itself', () => {
		shotListFor('clip').push('extra');
		expect(shotListFor('clip')).not.toContain('extra');
	});
	it('writes a brief and picks a kind of shoot', () => {
		const b = shootBrief('Sunday photos', 'photo-dump');
		expect(b.split(String.fromCharCode(10)).slice(0, 3)).toEqual([
			'For the post: Sunday photos',
			'',
			`- ${shotListFor('photo-dump')[0]}`
		]);
		expect(shootKindFor('clip')).toBe('video');
		expect(shootKindFor('event')).toBe('both');
		expect(shootKindFor('photo-dump')).toBe('photo');
	});
	it("uses a library format's own shots when the card came from one", () => {
		const b = shootBrief('Worship reel', 'clip', ['Upright, from the seats', 'One quiet moment']);
		expect(b.split(String.fromCharCode(10)).slice(2)).toEqual([
			'- Upright, from the seats',
			'- One quiet moment'
		]);
		expect(shootBrief('Worship reel', 'clip', [])).toBe(shootBrief('Worship reel', 'clip'));
	});
});
