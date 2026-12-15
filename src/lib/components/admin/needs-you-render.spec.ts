// A row a leader can settle in place (a gap, a "can't make it", an offer) must stay a button
// that opens its decision here, never a link to somewhere else (the audit found the open-job row
// sent people away, with Ask 2,000px further down). Every other row is one link to its page.
// Server-rendered markup (the phone layout: the pane only draws in a browser from 1024px),
// placeholder people.
import { describe, expect, it, vi } from 'vitest';
import { render } from 'svelte/server';
import { adminQueue, rowAction, type QueueInput } from '#lib/admin-queue.js';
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

	it('ends every row in one plain word: Fill, Answer, Approve or Open', () => {
		for (const i of items) expect(['Fill', 'Answer', 'Approve', 'Open']).toContain(rowAction(i));
		expect(rowAction(items.find((i) => i.key === 'open')!)).toBe('Fill');
		expect(rowAction(items.find((i) => i.key === 'enquiries')!)).toBe('Answer');
		expect(body).toMatch(/class="act[^"]*">Fill</);
		expect(body).toMatch(/class="act[^"]*">Answer</);
	});

	it('leaves out a row this leader put off, and lists it under Snoozed with a way back', () => {
		const enquiry = items.find((i) => i.key === 'enquiries')!;
		const some = render(NeedsYou, {
			props: {
				items,
				weeks: [],
				canEdit: true,
				today: '2026-12-01',
				snoozes: { [enquiry.id]: '2026-12-04' }
			}
		});
		expect(some.body).not.toContain(`href="${enquiry.href}"`);
		expect(some.body).toContain('Snoozed: 1 thing');
		// Another leader (no snoozes) still sees it.
		expect(body).toContain(`href="${enquiry.href}"`);
	});

	it('comes back on its day, and never hides a row on the day it is about', () => {
		const enquiry = items.find((i) => i.key === 'enquiries')!;
		const back = render(NeedsYou, {
			props: {
				items,
				weeks: [],
				canEdit: true,
				today: '2026-12-04',
				snoozes: { [enquiry.id]: '2026-12-04' }
			}
		});
		expect(back.body).toContain(`href="${enquiry.href}"`);
		expect(back.body).not.toContain('Snoozed:');
	});

	it('says one calm line when everything is snoozed', () => {
		const all = render(NeedsYou, {
			props: {
				items: items.slice(0, 1),
				weeks: [],
				today: '2026-12-01',
				snoozes: { [items[0].id]: '2026-12-04' }
			}
		});
		expect(all.body).toContain('Nothing needs you right now.');
		expect(all.body).toContain('Snoozed: 1 thing');
	});
});
