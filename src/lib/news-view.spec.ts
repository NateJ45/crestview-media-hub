// The Team news page's pure parts: filters, search, sort, date groups and neighbours. Placeholder
// posts only.
import { describe, expect, it } from 'vitest';
import {
	excerptOf,
	filterNews,
	groupByDate,
	matchesQuery,
	newsPublishLabel,
	neighbours,
	newsTeamOf,
	pinnedOf,
	sortByDate,
	teamsWithPosts,
	weekStart,
	type NewsRowData
} from './news-view';

const post = (slug: string, publishedAt: string, o: Partial<NewsRowData> = {}): NewsRowData => ({
	slug,
	title: `Post ${slug}`,
	audience: 'all',
	pinned: false,
	publishedAt,
	text: 'Placeholder words',
	forMe: false,
	...o
});

describe('teams and filters', () => {
	it('reads an audience as a team, none for everyone', () => {
		expect(newsTeamOf('all')).toBeNull();
		expect(newsTeamOf('Sound')).toBe('av');
		expect(newsTeamOf('Traditional')).toBe('av');
		expect(newsTeamOf('Photo')).toBe('creative');
		expect(newsTeamOf('creative')).toBe('creative');
		expect(newsTeamOf('worship')).toBe('worship');
	});

	it('offers a team pill only when it has a post, in a fixed order', () => {
		const items = [
			post('a', '2026-12-01T15:00:00Z', { audience: 'worship' }),
			post('b', '2026-12-01T15:00:00Z', { audience: 'Sound' })
		];
		expect(teamsWithPosts(items)).toEqual(['av', 'worship']);
		expect(teamsWithPosts([post('c', '2026-12-01T15:00:00Z')])).toEqual([]);
	});

	it('filters by view and by every word of the search, in title or body', () => {
		const items = [
			post('a', '2026-12-01T15:00:00Z', {
				audience: 'Sound',
				forMe: true,
				text: 'New cables in the booth'
			}),
			post('b', '2026-12-02T15:00:00Z', { audience: 'Photo', title: 'Shoot schedule' }),
			post('c', '2026-12-03T15:00:00Z')
		];
		expect(filterNews(items, 'all', '').map((n) => n.slug)).toEqual(['a', 'b', 'c']);
		expect(filterNews(items, 'me', '').map((n) => n.slug)).toEqual(['a']);
		expect(filterNews(items, 'creative', '').map((n) => n.slug)).toEqual(['b']);
		expect(filterNews(items, 'av', 'CABLES booth').map((n) => n.slug)).toEqual(['a']);
		expect(filterNews(items, 'all', 'shoot cables')).toEqual([]);
		expect(matchesQuery(items[1], '  ')).toBe(true);
		expect(matchesQuery(items[1], 'schedule')).toBe(true);
	});
});

describe('sort and date groups', () => {
	// today is Wednesday 2026-12-09 (church time); the week began Monday 2026-12-07.
	const today = '2026-12-09';
	const items = [
		post('mon', '2026-12-07T15:00:00Z'),
		post('earlier', '2026-12-02T15:00:00Z'),
		post('nov-late', '2026-11-20T15:00:00Z'),
		post('nov-early', '2026-11-02T15:00:00Z'),
		post('oct', '2026-10-15T15:00:00Z'),
		post('last-year', '2025-12-20T15:00:00Z')
	];

	it('finds the Monday of a week', () => {
		expect(weekStart('2026-12-09')).toBe('2026-12-07');
		expect(weekStart('2026-12-07')).toBe('2026-12-07');
		expect(weekStart('2026-12-13')).toBe('2026-12-07');
	});

	it('groups newest first: this week, earlier this month, then months', () => {
		const g = groupByDate(items, today);
		expect(g.map((x) => x.label)).toEqual([
			'This week',
			'Earlier this month',
			'November 2026',
			'October 2026',
			'December 2025'
		]);
		expect(g[2].items.map((n) => n.slug)).toEqual(['nov-late', 'nov-early']);
	});

	it('oldest first reverses the groups and the posts inside them', () => {
		const g = groupByDate(items, today, 'old');
		expect(g.map((x) => x.label)).toEqual([
			'December 2025',
			'October 2026',
			'November 2026',
			'Earlier this month',
			'This week'
		]);
		expect(g[2].items.map((n) => n.slug)).toEqual(['nov-early', 'nov-late']);
	});

	it('uses church time for the day, not UTC', () => {
		// 03:00 UTC on the 7th is still the 6th (Sunday) in New York: last week, this month.
		const g = groupByDate([post('late', '2026-12-07T03:00:00Z')], today);
		expect(g[0].label).toBe('Earlier this month');
	});

	it('an empty list has no groups, and a week spanning two months stays "This week"', () => {
		expect(groupByDate([], today)).toEqual([]);
		const g = groupByDate([post('x', '2026-12-01T15:00:00Z')], '2026-12-02');
		expect(g[0].label).toBe('This week');
	});

	it('sorts by date with the slug as a tie-break, and pins newest first', () => {
		const same = [post('b', '2026-12-01T15:00:00Z'), post('a', '2026-12-01T15:00:00Z')];
		expect(sortByDate(same, 'new').map((n) => n.slug)).toEqual(['a', 'b']);
		const pins = [
			post('p1', '2026-12-01T15:00:00Z', { pinned: true }),
			post('p2', '2026-12-05T15:00:00Z', { pinned: true }),
			post('n', '2026-12-06T15:00:00Z')
		];
		expect(pinnedOf(pins).map((n) => n.slug)).toEqual(['p2', 'p1']);
	});
});

describe('excerpt and neighbours', () => {
	it('cuts at a word and only marks a cut', () => {
		expect(excerptOf('Short words')).toBe('Short words');
		const long = 'word '.repeat(80);
		const e = excerptOf(long, 50);
		expect(e.endsWith('...')).toBe(true);
		expect(e.length).toBeLessThanOrEqual(53);
	});

	it('finds the newer and older post, null at the ends and for an unknown slug', () => {
		const items = [
			post('a', '2026-12-01T15:00:00Z'),
			post('b', '2026-12-02T15:00:00Z'),
			post('c', '2026-12-03T15:00:00Z')
		];
		expect(neighbours(items, 'b')).toMatchObject({ newer: { slug: 'c' }, older: { slug: 'a' } });
		expect(neighbours(items, 'c').newer).toBeNull();
		expect(neighbours(items, 'a').older).toBeNull();
		expect(neighbours(items, 'zzz')).toEqual({ newer: null, older: null });
	});
});

describe('newsPublishLabel', () => {
	it('says whether publishing emails anyone, and how many', () => {
		expect(newsPublishLabel({ send: true, sent: false, reach: 22 })).toBe('Publish and email 22');
		expect(newsPublishLabel({ send: false, sent: false, reach: 22 })).toBe('Publish, no email');
		expect(newsPublishLabel({ send: true, sent: false, reach: 0 })).toBe('Publish, no email');
		// Already sent once: later publishes never send again.
		expect(newsPublishLabel({ send: true, sent: true, reach: 22 })).toBe('Publish');
	});
});
