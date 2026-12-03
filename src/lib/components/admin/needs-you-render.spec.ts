// A row a leader can settle in place (a gap, a "can't make it", an offer) must stay a button
// that opens its decision here, never a link to somewhere else (the audit found the open-job row
// sent people away, with Ask 2,000px further down). Every other row is one link to its page.
// Server-rendered markup (the phone layout: the pane only draws in a browser from 1024px),
// placeholder people.
import { describe, expect, it, vi } from 'vitest';
import { render } from 'svelte/server';
import { adminQueue, type QueueInput } from '#lib/admin-queue.js';
import NeedsYou from './NeedsYou.svelte';

vi.mock('$app/state', () => ({
	page: { url: new URL('https://hub.example/admin'), data: {} }
}));

const day = { date: '2026-12-06', day: 'Sun, Dec 6' };
const input: QueueInput = {
	cant: [{ person: 'Pat', ...day, gap: 's1:cam', job: 'Camera', service: 'Traditional' }],
	asked: 0,
	offers: [
		{ id: 'o1', person: 'Sam', job: 'Sound', service: 'Traditional', ...day, gap: 's1:snd', at: '' }
	],
	weeks: [{ ...day, open: 3 }],
	open: [{ gap: 's1:pp', ...day, job: 'Slides', best: 'Nobody free and trained yet' }],
	enquiries: 1,
	signOffs: [],
	sync: 'ok',
	nextDate: '2026-12-06'
};

describe('Needs you rows', () => {
	const items = adminQueue(input);
	const { body } = render(NeedsYou, { props: { items, weeks: [], canEdit: true, now: 0 } });

	it('gives the open-job, cant and offer rows a gap decision', () => {
		for (const key of ['open', 'cant', 'offers']) {
			const row = items.find((i) => i.key === key);
			expect(row?.decide, key).toBe('gap');
			expect(row?.gap, key).toMatch(/^s1:/);
		}
	});

	it('draws each of them as a button, and the rest as one link to their page', () => {
		const buttons = body.match(/<button[^>]*class="row[^"]*"/g) ?? [];
		expect(buttons.length).toBe(items.filter((i) => i.decide).length);
		expect(buttons.length).toBeGreaterThanOrEqual(3);
		expect(body).toMatch(/<a[^>]*href="\/admin\/enquiries"[^>]*class="row/);
	});

	it('has one unique id a row', () => {
		expect(new Set(items.map((i) => i.id)).size).toBe(items.length);
	});

	it('shows the filter chips only when two or more groups have rows', () => {
		expect(body).toContain('aria-label="Show"');
		const sunday = items.filter((i) => i.when === 'sunday');
		expect(sunday.length).toBeGreaterThan(0);
		const one = render(NeedsYou, { props: { items: sunday, weeks: [], canEdit: true } });
		expect(one.body).not.toContain('aria-label="Show"');
	});

	it('is a calm "All clear" with nothing waiting', () => {
		const none = render(NeedsYou, { props: { items: [], weeks: [], canEdit: true } });
		expect(none.body).toContain('All clear');
		expect(none.body).not.toContain('Catch up');
	});
});
