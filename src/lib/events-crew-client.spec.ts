import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

// A row control only draws when the list declares the column that holds it (DataTable ignores
// an `actions` snippet without an `actions` column), and every crew change posts to the page's
// own guarded actions (now /my/events, the Manage view), never a new writer.
describe('events list controls', () => {
	const page = readFileSync('src/lib/components/events/EventsDesk.svelte', 'utf8');
	it('declares the actions column with Crew and a More menu, and no pickers inside the row', () => {
		expect(page).toMatch(/type: 'actions'/);
		expect(page).toContain('{#snippet actions(');
		expect(page).not.toContain('<RowSelect');
		expect(page).toContain('Crew for {r.ev.title}');
		expect(page).toContain('More for {r.ev.title}');
	});
	it('the client posts only to the existing event actions', () => {
		const src = readFileSync('src/lib/events-crew-client.ts', 'utf8');
		for (const a of ['assign', 'unassign', 'status', 'publish']) expect(src).toContain(`'${a}'`);
		expect(src).toContain('/my/events?/');
	});
});
