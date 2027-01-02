// The palette's groups: a page another group already shows is not listed again under Pages
// (flow audit 2026-12-11, "swap" and "mic"). Placeholder content only.
import { describe, expect, it } from 'vitest';
import type { Hit, HitGroup, UnitKind } from './kinds';
import type { Group } from './palette';
import type { SearchResult } from './types';
import { groupLabel, viewGroups } from './view';

const hit = (kind: UnitKind, title: string, href: string): Hit => ({
	uid: `${kind}:${href}`,
	ref: `${kind}:${href}`,
	kind,
	title,
	heading: '',
	href,
	snippet: { text: '', marks: [] },
	titleMarks: [],
	room: '',
	jobs: [],
	status: '',
	date: '',
	page: null,
	note: '',
	score: 1
});

const result = (kind: 'action' | 'screen', title: string, href: string): SearchResult => ({
	kind,
	key: `${kind}:${href}`,
	href,
	title,
	text: '',
	snippet: '',
	marks: [],
	score: 1
});

describe('viewGroups', () => {
	it('calls the screens group "Pages"', () => {
		expect(groupLabel('screen')).toBe('Pages');
	});

	it('drops a Pages row the actions already show, with or without the server', () => {
		const local: Group[] = [
			{ kind: 'action', hits: [result('action', 'Swap a Sunday', '/my/swap')] },
			{
				kind: 'screen',
				hits: [
					result('screen', 'Swap a Sunday', '/my/swap'),
					result('screen', 'Days away', '/my#away')
				]
			}
		];
		for (const server of [null, [] as HitGroup[]]) {
			const groups = viewGroups(server, local, 'swap');
			const pages = groups.find((g) => g.kind === 'screen')!;
			expect(pages.hits.map((h) => h.href)).toEqual(['/my#away']);
			expect(groups.find((g) => g.kind === 'action')!.hits).toHaveLength(1);
		}
	});

	it('leads with a job typed by its name and the word job, on both searches', () => {
		const people = '/my/team/people?team=av&open=camera';
		const sunday: HitGroup = {
			kind: 'sunday',
			count: 1,
			hits: [hit('sunday', 'Sun, Jan 3', '/my/schedule')]
		};
		const job = { ...hit('screen', 'Camera', people), note: 'AV job' };
		const quick: Group[] = [
			{ kind: 'screen', hits: [{ ...result('screen', 'Camera', people), where: 'AV job' }] }
		];
		const kinds = (query: string, server: HitGroup[], local: Group[] = []) =>
			viewGroups(server, local, query).map((g) => g.kind);
		const full: HitGroup[] = [sunday, { kind: 'screen', count: 1, hits: [job] }];
		expect(kinds('camera job', full)).toEqual(['screen', 'sunday']);
		expect(kinds('camera job', [sunday], quick)).toEqual(['screen', 'sunday']);
		expect(kinds('camera times', full)).toEqual(['sunday', 'screen']);
	});

	it('drops a gear item from Pages when Gear lists it, and an empty Pages group goes', () => {
		const server: HitGroup[] = [
			{ kind: 'gear', count: 1, hits: [hit('gear', 'Pulpit mic', '/my/gear/mic-1')] }
		];
		const local: Group[] = [
			{ kind: 'screen', hits: [result('screen', 'Pulpit mic', '/my/gear/mic-1#faults')] }
		];
		const groups = viewGroups(server, local, 'mic');
		expect(groups.map((g) => g.kind)).toEqual(['gear']);
	});
});
