// A job-cover row in Needs you must stay a button that opens the cover list in place, never a
// link to somewhere else (the audit found the open-job row sent people away, with Ask 2,000px
// further down). Server-rendered markup, placeholder people.
import { describe, expect, it, vi } from 'vitest';
import { render } from 'svelte/server';
import { adminQueue, type QueueInput } from '#lib/admin-queue.js';
import NeedsYou from './NeedsYou.svelte';

vi.mock('$app/state', () => ({
	page: { url: new URL('https://hub.example/admin'), data: {} }
}));

const input: QueueInput = {
	cant: [{ person: 'Pat', day: 'Sun, Dec 6' }],
	asked: 0,
	offers: 1,
	weeks: [{ date: '2026-12-06', day: 'Sun, Dec 6', open: 2 }],
	enquiries: 1,
	signOffs: [],
	sync: 'ok',
	nextDate: '2026-12-06'
};

describe('Needs you cover rows', () => {
	const items = adminQueue(input);
	const { body } = render(NeedsYou, { props: { items, weeks: [], canEdit: true, now: 0 } });

	it('gives the open-job, cant and offer rows a date so their cover list can open', () => {
		for (const key of ['open', 'cant', 'offers']) {
			expect(items.find((i) => i.key === key)?.date, key).toBe('2026-12-06');
		}
	});

	it('draws each of them as an expanding button, not a link', () => {
		for (const key of ['open', 'cant', 'offers']) {
			const li = new RegExp(`data-cover-row="${key}"[^>]*>\\s*<button[^>]*aria-expanded="false"`);
			expect(body, key).toMatch(li);
		}
		// Other rows stay links to where they are settled.
		expect(body).toMatch(/<a class="qrow[^"]*" href="\/admin\/enquiries"/);
	});
});

describe('Needs you empty lanes', () => {
	const all = adminQueue(input);
	const sunday = all.filter((i) => i.when === 'sunday');

	it('draws one quiet line naming the empty lanes, and no tiles for a single lane', () => {
		expect(sunday.length).toBeGreaterThan(0);
		const { body } = render(NeedsYou, { props: { items: sunday, weeks: [], canEdit: true } });
		expect(body).toContain('Nothing today or later.');
		expect(body).not.toContain('Nothing here.');
		expect(body).not.toMatch(/class="tiles/);
		expect(body).toContain('--lanes: 1');
	});
});
