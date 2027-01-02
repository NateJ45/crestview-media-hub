import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

// A DataTable only draws row buttons and cells when the list declares the `actions` column (or a
// `custom` one) that holds them, so each page that moved its writes onto the row is checked for
// the column, its snippet and the control. Every change posts to the page's own guarded actions.
const read = (p: string) => readFileSync(p, 'utf8');
const ADMIN = 'src/routes/(admin)/admin';

describe('band People list', () => {
	const page = read('src/lib/components/worship/BandPeopleDesk.svelte');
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
		const srv = read('src/lib/server/band-people-route.ts');
		expect(srv).toContain('const skill = async');
		expect(srv).toContain('const prefs = async');
		expect(srv).toContain('setBandSkill');
		expect(srv).toContain('setBandPrefs');
		expect(srv).toContain("requireBand(locals, url, 'band.people')");
	});
});

describe('Creative People list (a view of /my/team/people)', () => {
	const page = read('src/lib/components/profile/CreativeDesk.svelte');
	it('declares the actions column, the cell snippet and the row controls', () => {
		expect(page).toMatch(/type: 'actions'/);
		expect(page).toMatch(/key: 'services'.*type: 'custom'/);
		expect(page).toMatch(/key: 'marks'.*type: 'custom'/);
		expect(page).toContain('{#snippet actions(');
		expect(page).toContain('<RowSelect');
		expect(page).toContain('Take off');
		expect(page).toContain('Sign off');
		expect(page).toContain('Mark {levelWord(up)}');
	});
	it('only the new-person form remains', () => {
		expect((page.match(/<form/g) ?? []).length).toBe(1);
	});
});

describe('band client', () => {
	const src = read('src/lib/band-client.ts');
	it("posts only to the pages' own actions", () => {
		for (const a of ['bandSkill', 'bandPrefs', 'bandAdd', 'bandRemove'])
			expect(src).toContain(`'${a}'`);
		expect(src).toContain('/my/team/people');
	});
});
