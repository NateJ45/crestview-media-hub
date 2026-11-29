import { describe, expect, it } from 'vitest';
import { createRawSnippet } from 'svelte';
import { render } from 'svelte/server';
import Avatar from './Avatar.svelte';
import DataTable from './DataTable.svelte';
import Field from './Field.svelte';
import IconButton from './IconButton.svelte';
import JobCell from './JobCell.svelte';
import Segmented from './Segmented.svelte';
import StageBoard from './StageBoard.svelte';
import type { Column } from './data-table.js';

// Server-rendered markup: what a screen reader and a no-script browser get.
type R = { id: number; name: string; role: string; day: string; n: number };
const rows: R[] = [
	{ id: 1, name: 'Sam', role: 'Lead', day: '2026-12-07', n: 12 },
	{ id: 2, name: 'Pat', role: 'Trainee', day: '2026-11-30', n: 3 }
];
const columns: Column<R>[] = [
	{ key: 'name', label: 'Name', type: 'person', sortable: true, sub: (r) => r.role },
	{ key: 'day', label: 'Next Sunday', type: 'date' },
	{ key: 'n', label: 'Sundays', type: 'number', sortable: true }
];

describe('kit markup', () => {
	it('DataTable: worded sortable heads, aria-sort, one link per row, labels for the stacked card', () => {
		const { body } = render(DataTable<R>, {
			props: {
				columns,
				rows,
				rowKey: (r: R) => r.id,
				caption: 'People',
				href: (r: R) => `/admin/people/${r.name}`,
				sort: { key: 'n', dir: 'desc' }
			}
		});
		expect(body).toMatch(/<caption class="[^"]*visually-hidden/);
		expect(body).toMatch(/aria-sort="descending"/);
		expect(body).toMatch(/aria-sort="none"/);
		expect(body.match(/class="rowlink /g)).toHaveLength(2);
		expect(body).toContain('href="/admin/people/Sam"');
		expect(body).toContain('data-label="Next Sunday"');
		expect(body).toContain('Mon, Dec 7');
		// sorted by Sundays descending: Sam (12) before Pat (3)
		expect(body.indexOf('Sam')).toBeLessThan(body.indexOf('Pat'));
		expect(body).toContain('Lead');
	});
	it('IconButton: the label is the accessible name and the tooltip text', () => {
		const { body } = render(IconButton, { props: { icon: 'edit', label: "Edit Sam's Sunday" } });
		expect(body).toContain(`aria-label="Edit Sam's Sunday"`);
		expect(body).toContain('role="tooltip"');
	});
	it('DataTable: an empty table shows the empty slot only when given one', () => {
		const { body } = render(DataTable<R>, {
			props: { columns, rows: [], rowKey: (r: R) => r.id, caption: 'People' }
		});
		expect(body).not.toMatch(/class="empty /);
	});
	it('Field: select, textarea and checkbox carry label, hint and error wiring', () => {
		const sel = render(Field, {
			props: {
				label: 'Job',
				id: 'job',
				type: 'select',
				hint: 'Pick one',
				error: 'Required',
				options: [
					{ value: 'a', label: 'Sound' },
					{ value: 'b', label: 'Camera' }
				]
			}
		}).body;
		expect(sel).toContain('<select');
		expect(sel).toContain('aria-describedby="job-hint job-err"');
		expect(sel).toContain('aria-invalid="true"');
		expect(sel).toContain('Camera');
		const ta = render(Field, {
			props: { label: 'Notes', id: 'n', type: 'textarea', rows: 6 }
		}).body;
		expect(ta).toContain('<textarea');
		expect(ta).toContain('rows="6"');
		const cb = render(Field, {
			props: { label: 'Remind me', id: 'r', type: 'checkbox', hint: 'Not on yet' }
		}).body;
		expect(cb).toContain('type="checkbox"');
		expect(cb).toContain('aria-describedby="r-hint"');
		// Several boxes can share a name, so each must post its own value.
		for (const value of ['1st', '3rd', 'Yes']) {
			const box = render(Field, {
				props: { label: value, id: value, type: 'checkbox', name: 'never', value }
			}).body;
			expect(box).toContain(`value="${value}"`);
		}
		// With no value the attribute is left off, so a single box still posts "on".
		expect(cb).not.toContain('value=');
		const email = render(Field, { props: { label: 'Email', id: 'e', type: 'email' } }).body;
		expect(email).toContain('type="email"');
	});
	it('Segmented: radio group with a hidden legend and a worded label per option', () => {
		const { body } = render(Segmented, {
			props: {
				name: 'view',
				legend: 'View',
				value: 'past',
				options: [
					{ value: 'up', label: 'Upcoming' },
					{ value: 'past', label: 'Past' }
				]
			}
		});
		expect(body.match(/type="radio"/g)).toHaveLength(2);
		expect(body).toContain('Upcoming');
		expect(body).toMatch(/value="past"[^>]*checked|checked[^>]*value="past"/);
	});
	it('StageBoard: a labelled group, a count per stage, and a Move menu on each card', () => {
		type C = { id: string; stage: string; name: string };
		const { body } = render(StageBoard<C>, {
			props: {
				label: 'Enquiries',
				stages: [
					{ id: 'a', label: 'First' },
					{ id: 'b', label: 'Second', collapsed: true }
				],
				cards: [
					{ id: '1', stage: 'a', name: 'Sam' },
					{ id: '2', stage: 'a', name: 'Pat' }
				],
				cardLabel: (c: C) => c.name,
				onmove: () => {},
				card: createRawSnippet((c: () => C) => ({ render: () => `<span>${c().name}</span>` }))
			}
		});
		expect(body).toContain('aria-label="Enquiries"');
		expect(body.match(/data-stage=/g)).toHaveLength(2);
		expect(body).toContain('aria-label="2 cards"');
		expect(body).toContain('aria-label="0 cards"');
		expect(body).toContain('Move Sam to another stage');
		expect(body).toContain('Move to Second');
		expect(body).toContain('Second 0');
	});
	it('Avatar is decorative beside a name and labelled on its own; JobCell names the job', () => {
		expect(render(Avatar, { props: { name: 'sam' } }).body).toContain('aria-hidden="true"');
		const solo = render(Avatar, { props: { name: 'sam', label: 'Sam' } }).body;
		expect(solo).toContain('role="img"');
		expect(solo).toContain('>S<');
		expect(render(JobCell, { props: { job: 'cam' } }).body).toContain('Camera');
	});
});
