// The palette's suggestions before typing: role, job, service day and visibility.
// Invented items only.
import { describe, expect, it } from 'vitest';
import { suggestionsFor, ASKS_MAX, SUGGEST_CARDS } from './palette';
import type { SearchItem, SearchNow } from './types';

const item = (key: string, kind: SearchItem['kind'], extra: Partial<SearchItem> = {}) =>
	({ kind, key, href: `/${key}`, title: key, text: '', ...extra }) as SearchItem;

const team: SearchItem[] = [
	item('action:my-checklist', 'action'),
	item('action:this-sunday', 'action'),
	item('action:my-next', 'action'),
	item('action:swap', 'action'),
	item('panic:no-sound', 'fix', { job: 'sound' }),
	item('panic:feedback', 'fix', { job: 'sound' }),
	item('panic:mic-dead', 'fix', { job: 'sound' }),
	item('panic:hiss', 'fix', { job: 'sound' }),
	item('panic:stream-down', 'fix', { job: 'stream' }),
	item('panic:power', 'fix'),
	item('guide:troubleshooting/no-sound', 'fix')
];
const TODAY = '2026-12-06';
const serving = (jobs: string[], date = TODAY): SearchNow => ({
	audience: 'team',
	coordinator: false,
	next: { date, jobs }
});
const keys = (s: ReturnType<typeof suggestionsFor>) => s.hits.map((h) => h.key);

describe('suggestionsFor', () => {
	it('gives nothing for an older saved list without `now`', () => {
		expect(suggestionsFor(team, undefined, TODAY)).toEqual({ label: '', hits: [], asks: [] });
	});

	it('on a service day for someone serving: checklist, their job cards, who is on', () => {
		const s = suggestionsFor(team, serving(['sound']), TODAY);
		expect(s.label).toBe('For today');
		expect(keys(s)).toEqual([
			'action:my-checklist',
			'panic:no-sound',
			'panic:feedback',
			'panic:mic-dead',
			'action:this-sunday'
		]);
		expect(s.hits.find((h) => h.key === 'action:this-sunday')?.title).toBe("Who's on with me?");
		expect(keys(s).filter((k) => k.startsWith('panic:'))).toHaveLength(SUGGEST_CARDS);
	});

	it('takes only the cards for their own jobs, never another job or a guide', () => {
		const s = suggestionsFor(team, serving(['stream']), TODAY);
		expect(keys(s)).toContain('panic:stream-down');
		expect(keys(s).some((k) => k.startsWith('panic:no-sound'))).toBe(false);
		expect(keys(s)).not.toContain('panic:power');
		expect(keys(s)).not.toContain('guide:troubleshooting/no-sound');
	});

	it('asks about their own job first on a serving day', () => {
		const s = suggestionsFor(team, serving(['pp']), TODAY);
		expect(s.asks[0]).toBe('What if the slides freeze?');
		expect(s.asks).toContain('Who is on ProPresenter this Sunday?');
	});

	it('on other days: next Sunday and swap, not the serving rows', () => {
		const s = suggestionsFor(team, serving(['sound'], '2026-12-13'), TODAY);
		expect(s.label).toBe('Suggested');
		expect(keys(s)).toEqual(['action:my-next', 'action:swap']);
		expect(s.asks[0]).toBe('When am I on next?');
	});

	it('with no Sunday ahead still offers what the list has', () => {
		const s = suggestionsFor(team, { audience: 'team', coordinator: false, next: null }, TODAY);
		expect(keys(s)).toEqual(['action:my-next', 'action:swap']);
	});

	it('puts "Confirm my next Sunday" first while it waits, in place of "My next Sunday"', () => {
		const s = suggestionsFor(
			[...team, item('action:confirm-next', 'action')],
			serving(['sound'], '2026-12-13'),
			TODAY
		);
		expect(keys(s)).toEqual(['action:confirm-next', 'action:swap']);
	});

	it('leaders also get open jobs and the schedule', () => {
		const list = [...team, item('action:gaps', 'action'), item('action:schedule', 'action')];
		const s = suggestionsFor(list, { audience: 'team', coordinator: true, next: null }, TODAY);
		expect(keys(s)).toEqual(['action:my-next', 'action:swap', 'action:gaps', 'action:schedule']);
	});

	it('suggests nothing the list does not hold (the same visibility as search)', () => {
		const s = suggestionsFor([], serving(['sound']), TODAY);
		expect(s.hits).toEqual([]);
		const noSwap = team.filter((i) => i.key !== 'action:swap');
		expect(keys(suggestionsFor(noSwap, serving(['sound'], '2026-12-13'), TODAY))).not.toContain(
			'action:swap'
		);
		// A coordinator flag never adds a row the list lacks.
		const c = suggestionsFor(team, { audience: 'team', coordinator: true, next: null }, TODAY);
		expect(keys(c)).not.toContain('action:gaps');
	});

	it('worship-only readers get their order and news, never team rows', () => {
		const list = [
			...team,
			item('screen:/worship-team/order', 'screen'),
			item('screen:/worship-team/news', 'screen'),
			item('screen:/worship-team', 'screen')
		];
		const s = suggestionsFor(list, { audience: 'worship', coordinator: false, next: null }, TODAY);
		expect(keys(s)).toEqual([
			'screen:/worship-team/order',
			'screen:/worship-team/news',
			'screen:/worship-team'
		]);
	});

	it('a worship or staff reader is never treated as serving', () => {
		const list = [item('screen:/admin/staff', 'screen'), item('screen:/wiki', 'screen'), ...team];
		const s = suggestionsFor(
			list,
			{ audience: 'staff', coordinator: false, next: { date: TODAY, jobs: ['sound'] } },
			TODAY
		);
		expect(s.label).toBe('Suggested');
		expect(keys(s)).toEqual(['screen:/admin/staff', 'screen:/wiki']);
	});

	it('asks are questions, at most four, with no names', () => {
		for (const now of [
			serving(['sound', 'stream']),
			serving(['cam'], '2026-12-13'),
			{ audience: 'worship', coordinator: false, next: null } as SearchNow,
			{ audience: 'staff', coordinator: false, next: null } as SearchNow
		]) {
			const { asks } = suggestionsFor(team, now, TODAY);
			expect(asks.length).toBeGreaterThan(0);
			expect(asks.length).toBeLessThanOrEqual(ASKS_MAX);
			for (const a of asks) expect(a).toMatch(/\?$/);
			expect(new Set(asks).size).toBe(asks.length);
		}
	});
});
