import { describe, expect, it } from 'vitest';
import { impactOf, rankReplacing, type ReplaceFacts } from './gear-impact.js';
import type { ViewMap } from './gear-map.js';

const box = (id: string, label: string, status = 'installed', planId = '') =>
	({ id, label, x: 0, y: 0, w: 120, h: 60, gearId: '', status, planId, gear: null }) as never;
const line = (id: string, from: string, to: string, status = 'installed') =>
	({ id, from, to, type: 'audio', status, fromPort: '', toPort: '', tag: '', planId: '' }) as never;

const map = (boxes: unknown[], lines: unknown[]) =>
	({
		id: 'mp1',
		name: 'Placeholder',
		room: 'Room',
		kind: 'signal',
		boxes,
		lines
	}) as unknown as ViewMap;

describe('impactOf', () => {
	it('names what loses signal downstream, never the box itself', () => {
		const m = map(
			[box('a', 'Desk'), box('b', 'Stagebox'), box('c', 'Stream PC')],
			[line('l1', 'a', 'b'), line('l2', 'b', 'c')]
		);
		const r = impactOf(m, 'a');
		expect(r.names).toEqual(['Stagebox', 'Stream PC']);
		expect(r.line).toBe('If this is out, Stagebox and Stream PC lose signal.');
	});
	it('is calm when nothing depends on it, and survives a loop', () => {
		const m = map(
			[box('a', 'Desk'), box('b', 'Stagebox')],
			[line('l1', 'a', 'b'), line('l2', 'b', 'a')]
		);
		expect(impactOf(m, 'a').names).toEqual(['Stagebox']);
		expect(impactOf(map([box('a', 'Desk')], []), 'a').line).toBe(
			'Nothing else on the map depends on it.'
		);
	});
	it('ignores planned parts', () => {
		const m = map(
			[box('a', 'Desk'), box('b', 'New PC', 'planned', 'pj1')],
			[line('l1', 'a', 'b', 'planned')]
		);
		expect(impactOf(m, 'a').names).toEqual([]);
		expect(impactOf(m, 'b').line).toBe('It is not on the map as it is today.');
	});
	it('shortens a long list', () => {
		const ids = ['b', 'c', 'd', 'e', 'f', 'g'];
		const m = map(
			[box('a', 'Desk'), ...ids.map((i) => box(i, `Box ${i}`))],
			ids.map((i) => line(`l${i}`, 'a', i))
		);
		expect(impactOf(m, 'a').line).toContain('and 2 more lose signal');
	});
});

describe('rankReplacing', () => {
	const f = (o: Partial<ReplaceFacts>): ReplaceFacts => ({
		boxId: 'b',
		gearId: 'g',
		name: 'Item',
		openFaults: 0,
		recentFaults: 0,
		installedYear: null,
		downstream: 0,
		...o
	});
	it('leaves out boxes with nothing to say', () => {
		expect(rankReplacing([f({})], 2026)).toEqual([]);
		expect(rankReplacing([f({ installedYear: 2024 })], 2026)).toEqual([]);
	});
	it('puts open reports first and says why in words', () => {
		const rows = rankReplacing(
			[
				f({ name: 'Old', installedYear: 2015 }),
				f({ name: 'Flaky', openFaults: 2, recentFaults: 3, downstream: 3 })
			],
			2026
		);
		expect(rows.map((r) => r.name)).toEqual(['Flaky', 'Old']);
		expect(rows[0].reasons).toEqual([
			'2 open reports',
			'1 fixed report in the last year',
			'3 boxes depend on it'
		]);
		expect(rows[1].reasons).toEqual(['installed in 2015']);
	});
	it('uses no price, red or person wording', () => {
		const r = rankReplacing([f({ openFaults: 1 })], 2026)[0];
		expect(r.reasons.join(' ').toLowerCase()).not.toMatch(/price|cost|\$|red|blame/);
	});
});
