// The usual order: a fixed template per service, cues only for jobs the service has.
import { describe, expect, it } from 'vitest';
import { KINDS, ORDERS, firstJob, firstService, kindLabel, numbered } from './order';

describe('the usual order', () => {
	it('numbers every item once, in order, across the sections', () => {
		for (const o of Object.values(ORDERS)) {
			const items = numbered(o);
			expect(items.map((i) => i.n)).toEqual(items.map((_, i) => i + 1));
			expect(items.length).toBe(o.sections.reduce((n, s) => n + s.items.length, 0));
		}
	});

	it('gives cues only for the jobs that service has', () => {
		for (const o of Object.values(ORDERS)) {
			for (const i of numbered(o)) {
				for (const job of Object.keys(i.cues)) expect(o.jobs).toContain(job);
			}
		}
		expect(ORDERS.Contemporary.jobs).toEqual(['sound', 'pp']);
	});

	it('labels every kind with a word and writes no em-dashes or names', () => {
		for (const k of KINDS) expect(kindLabel(k.key)).toBe(k.label);
		const text = JSON.stringify(ORDERS);
		expect(text).not.toMatch(/\u2014/);
		expect(text).not.toMatch(/\b(Sam|Pat|Jordan|Nathan)\b/);
	});

	it('opens on the service and job you serve, else Traditional and its first job', () => {
		expect(firstService([])).toBe('Traditional');
		expect(firstService(['Contemporary'])).toBe('Contemporary');
		expect(firstJob(ORDERS.Traditional, ['stream'])).toBe('stream');
		expect(firstJob(ORDERS.Contemporary, ['cam'])).toBe('sound');
		expect(firstJob(ORDERS.Traditional, [])).toBe('sound');
	});
});
