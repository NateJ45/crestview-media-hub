import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { render } from 'svelte/server';
import { createRawSnippet } from 'svelte';
import { DataTable, type Column } from '#lib/components/ui/index.js';
import RowArchive from './RowArchive.svelte';

// The row's Archive button only draws when the list has a column of type 'actions' (DataTable
// ignores an `actions` snippet otherwise). This once passed CI with the button missing.
describe('row archive', () => {
	it('RowArchive words its button for the item', () => {
		const { body } = render(RowArchive, {
			props: { base: '/admin/news', slug: 'a', title: 'Mics', archived: false }
		});
		expect(body).toContain('Archive');
		expect(body).toContain('Mics');
		expect(
			render(RowArchive, { props: { base: '/x', slug: 'a', title: 'Mics', archived: true } }).body
		).toContain('Bring back');
	});
	it('news and meetings lists declare an actions column and pass the snippet', () => {
		for (const page of ['news', 'meetings', 'courses'] as const) {
			// These lists are views of a team page (step 11): their components hold the tables.
			const file = {
				news: 'src/lib/components/team/NewsManage.svelte',
				meetings: 'src/lib/components/events/MeetingsDesk.svelte',
				courses: 'src/lib/components/academy-edit/CoursesView.svelte'
			}[page];
			const src = readFileSync(file, 'utf8');
			expect(src).toMatch(/type: 'actions'/);
			expect(src).toContain('{#snippet actions(');
		}
	});
	it('DataTable draws the actions snippet only with an actions column', () => {
		type R = { slug: string; title: string };
		const actions = createRawSnippet<[R]>(() => ({ render: () => '<b>ROWBTN</b>' }));
		const draw = (columns: Column<R>[]) =>
			render(DataTable<R>, {
				props: {
					columns,
					rows: [{ slug: 'a', title: 'Mics' }],
					rowKey: (r: R) => r.slug,
					caption: 'x',
					actions
				}
			}).body;
		const item: Column<R> = { key: 'title', label: 'Item' };
		expect(draw([item])).not.toContain('ROWBTN');
		expect(draw([item, { key: 'act', label: 'Actions', type: 'actions' }])).toContain('ROWBTN');
	});
});
