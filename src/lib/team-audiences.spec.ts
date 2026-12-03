// Slice 5 of docs/TEAM-AUDIENCES-PLAN.md, the pure parts: who writes Creative news, who reads
// it, and the Library's "Other teams" order. Placeholder data only.
import { describe, expect, it } from 'vitest';
import { fitsReader, type Reader } from './announcements';
import { libraryShelves, shelfTeam, type LibraryItem } from './academy-library';
import {
	canEditNewsFor,
	newsAudiencesFor,
	newsLimitedToTeams,
	startAudienceFor
} from './worship-access';

describe('Creative news', () => {
	it('the Creative lead writes for the Creative team only', () => {
		const lead = ['guest', 'creative:lead', 'creative:member'] as const;
		expect(newsAudiencesFor([...lead])).toEqual(['creative']);
		expect(newsLimitedToTeams([...lead])).toBe(true);
		expect(startAudienceFor([...lead])).toBe('creative');
		expect(canEditNewsFor([...lead], 'creative')).toBe(true);
		for (const other of ['all', 'worship', 'Sound', 'Photo', 'Traditional', null])
			expect(canEditNewsFor([...lead], other), String(other)).toBe(false);
	});

	it('the worship leader still writes for the Worship team only', () => {
		expect(newsAudiencesFor(['guest', 'worship:lead'])).toEqual(['worship']);
		expect(canEditNewsFor(['guest', 'worship:lead'], 'creative')).toBe(false);
	});

	it('news.edit holders are not limited, and a member writes nothing', () => {
		expect(newsAudiencesFor(['coordinator'])).toBeNull();
		expect(canEditNewsFor(['editor'], 'creative')).toBe(true);
		expect(startAudienceFor(['coordinator'])).toBe('all');
		expect(newsAudiencesFor(['volunteer', 'creative:member'])).toEqual([]);
		expect(canEditNewsFor(['volunteer', 'creative:member'], 'creative')).toBe(false);
	});

	it('the creative audience reaches Creative readers and those who see everything', () => {
		const base: Reader = { seesAll: false, jobs: new Set(), services: new Set(), worship: false };
		expect(fitsReader('creative', base)).toBe(false);
		expect(fitsReader('creative', { ...base, creative: true })).toBe(true);
		expect(fitsReader('creative', { ...base, seesAll: true })).toBe(true);
		expect(fitsReader('Photo', { ...base, jobs: new Set(['Photo']) })).toBe(true);
	});
});

describe('Library: other teams under "Other teams"', () => {
	const course = (id: string, jobs: LibraryItem['jobs'], worship = false): LibraryItem => ({
		kind: 'course',
		id: `course:${id}`,
		title: id,
		summary: '',
		href: `/my/learn/c/${id}`,
		jobs,
		state: '',
		...(worship ? { worship: true } : {})
	});
	const items = [
		course('sound-1', ['sound']),
		course('photo-1', ['photo']),
		course('all-1', []),
		course('band-1', [], true)
	];

	it('an AV person: everyone and AV first, then Photo and Worship marked other', () => {
		const s = libraryShelves(items, [], ['av']);
		expect(s.map((x) => [x.id, x.other])).toEqual([
			['everyone', false],
			['sound', false],
			['photo', true],
			['worship', true]
		]);
	});

	it('a Creative-only person: Photo first, the AV shelf is other but still there', () => {
		const s = libraryShelves(items, ['photo'], ['creative']);
		expect(s.map((x) => [x.id, x.other])).toEqual([
			['photo', false],
			['everyone', false],
			['sound', true],
			['worship', true]
		]);
	});

	it('no teams given: no split, and worship courses never sit in "For everyone"', () => {
		const s = libraryShelves(items);
		expect(s.every((x) => !x.other)).toBe(true);
		expect(s.find((x) => x.id === 'everyone')!.courses.map((c) => c.id)).toEqual(['course:all-1']);
		expect(shelfTeam('worship')).toBe('worship');
		expect(shelfTeam('video')).toBe('creative');
		expect(shelfTeam('everyone')).toBeNull();
	});
});
