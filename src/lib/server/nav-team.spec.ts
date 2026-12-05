// nav_team over the real migrations (node:sqlite): the team workspace a person last switched to,
// no row = no choice, a switch updates the row, and only a workspace team is ever stored.
import { describe, expect, it } from 'vitest';
import { AUDIENCES, audienceTeam } from '../announcements';
import { rolesOf } from '../capabilities';
import { memoryD1 } from './d1-sqlite.testutil';
import { getNavTeam, setNavTeam, workspaceFor } from './nav-team';

describe('nav_team', () => {
	it('has no choice until the person switches, then remembers the last one', async () => {
		const db = memoryD1();
		expect(await getNavTeam(db, 'Sam')).toBeNull();
		expect(await setNavTeam(db, 'Sam', 'creative')).toBe(true);
		expect(await getNavTeam(db, 'Sam')).toBe('creative');
		expect(await setNavTeam(db, 'Sam', 'av')).toBe(true);
		expect(await getNavTeam(db, 'Sam')).toBe('av');
		expect(await getNavTeam(db, 'Pat')).toBeNull();
		const n = db.raw.prepare(`SELECT COUNT(*) AS n FROM nav_team`).get() as { n: number };
		expect(n.n).toBe(1);
	});

	it('refuses a team that is not a workspace, and an empty person', async () => {
		const db = memoryD1();
		for (const team of ['worship', 'youth', '', null, 7]) {
			expect(await setNavTeam(db, 'Sam', team)).toBe(false);
		}
		expect(await setNavTeam(db, '', 'av')).toBe(false);
		expect(await getNavTeam(db, 'Sam')).toBeNull();
		expect(await getNavTeam(db, '')).toBeNull();
	});
});

describe('workspaceFor and audienceTeam', () => {
	const both = rolesOf('volunteer', [], ['av:member', 'creative:member']);
	const one = rolesOf('volunteer', [], ['av:member']);

	it('gives no workspace to someone with one team, so their pages are not split', async () => {
		const db = memoryD1();
		await setNavTeam(db, 'Sam', 'creative');
		expect(await workspaceFor(db, { roles: one, person: 'Sam' }, '/my/news')).toBeUndefined();
	});

	it('follows the stored choice on shared pages and the page itself on a team page', async () => {
		const db = memoryD1();
		const who = { roles: both, person: 'Sam' };
		expect(await workspaceFor(db, who, '/my/news')).toBe('av');
		await setNavTeam(db, 'Sam', 'creative');
		expect(await workspaceFor(db, who, '/my/news')).toBe('creative');
		expect(await workspaceFor(db, who, '/my/learn/library')).toBe('creative');
		expect(await workspaceFor(db, who, '/my/gear')).toBe('av');
	});

	it('sorts news audiences into a team workspace, or none for shared ones', () => {
		expect(AUDIENCES.map((a) => [a.value, audienceTeam(a.value)])).toEqual([
			['all', null],
			['worship', null],
			['creative', 'creative'],
			['Sound', 'av'],
			['ProPresenter', 'av'],
			['Stream', 'av'],
			['Camera', 'av'],
			['Photo', 'creative'],
			['Video', 'creative'],
			['Traditional', 'av'],
			['Contemporary', 'av']
		]);
	});
});
