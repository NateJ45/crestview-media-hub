import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

// A DataTable only draws row buttons and cells when the list declares the `actions` column (or a
// `custom` one) that holds them, so each page that moved its writes onto the row is checked for
// the column, its snippet and the control. Every change posts to the page's own guarded actions.
const read = (p: string) => readFileSync(p, 'utf8');
const ADMIN = 'src/routes/(admin)/admin';

describe('band People list', () => {
	const page = read(`${ADMIN}/worship/band/people/+page.svelte`);
	it('declares the columns that hold its row controls', () => {
		expect(page).toMatch(/type: 'actions'/);
		expect(page).toMatch(/key: 'max', label: 'Most a month', type: 'custom'/);
		expect(page).toContain('{#snippet actions(');
		expect(page).toContain('{#snippet cell(');
		expect(page).toContain('<RowSelect');
		expect(page).toContain('Take off');
		expect(page).toContain('Edit');
	});
	it('has no side forms but the new-person one, and no Save per card', () => {
		expect((page.match(/<form/g) ?? []).length).toBe(1);
		expect(page).not.toContain('>Save<');
	});
	it('the server adds one-position and preferences writes over the existing writers', () => {
		const srv = read(`${ADMIN}/worship/band/people/+page.server.ts`);
		expect(srv).toContain('skill: async');
		expect(srv).toContain('prefs: async');
		expect(srv).toContain('setBandSkill');
		expect(srv).toContain('setBandPrefs');
		expect(srv).toContain("requireBand(locals, url, 'band.people')");
	});
});

describe('band Schedule', () => {
	const page = read(`${ADMIN}/worship/band/+page.svelte`);
	it('puts a select on every seat and saves through the client, with no receipt form', () => {
		expect(page).toContain('<RowSelect');
		expect(page).toContain('setSeat(');
		expect(page).toContain('setNeeded(');
		expect(page).not.toContain('action="?/slot"');
		expect(page).not.toContain('action="?/needed"');
		expect(page).not.toContain('form?.message');
	});
});

describe('Creative People list', () => {
	const page = read(`${ADMIN}/creative/people/+page.svelte`);
	it('declares the actions column, the cell snippet and the row controls', () => {
		expect(page).toMatch(/type: 'actions'/);
		expect(page).toMatch(/key: 'services'.*type: 'custom'/);
		expect(page).toMatch(/key: 'marks'.*type: 'custom'/);
		expect(page).toContain('{#snippet actions(');
		expect(page).toContain('<RowSelect');
		expect(page).toContain('Take off');
		expect(page).toContain('Sign off');
		expect(page).toContain('Mark {up}');
	});
	it('only the new-person form remains', () => {
		expect((page.match(/<form/g) ?? []).length).toBe(1);
	});
});

describe('band client', () => {
	const src = read('src/lib/band-client.ts');
	it("posts only to the pages' own actions", () => {
		for (const a of ['slot', 'needed', 'details', 'skill', 'prefs', 'add', 'remove'])
			expect(src).toContain(`'${a}'`);
		expect(src).toContain('/admin/worship/band');
	});
});
