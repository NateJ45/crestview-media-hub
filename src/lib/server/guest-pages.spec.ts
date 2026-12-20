// The leader pages that moved onto team pages (2026-12-19) open for the same people as before,
// including someone who leads but is not on the rota (base role `guest`), whom the team layout
// turns away from any page `guestMayOpen` does not list. An AV leader always has base role
// `coordinator` (access.ts), so is never asked.
import { describe, expect, it, vi } from 'vitest';
import { can, type AnyRole, type Capability } from '#lib/capabilities.js';

vi.mock('cloudflare:workers', () => ({ env: {} }));
const { guestMayOpen } = await import('./guest-pages.js');

const MOVED: [string, Capability[]][] = [
	['/my/learn/team', ['rota.read', 'learning.assign']],
	['/my/gear', ['gear.manage']],
	['/my/gear/faults', ['faults.manage']],
	['/my/gear/map', ['gear.manage']],
	['/my/help', ['panic.edit']],
	['/my/team/people', ['rota.read', 'band.people', 'choir.manage']]
];
const KINDS: Record<string, AnyRole[]> = {
	'church staff': ['guest', 'viewer'],
	pastor: ['guest', 'pastor'],
	editor: ['guest', 'editor'],
	'worship leader': ['guest', 'worshipLead', 'worship:lead'],
	'Creative leader': ['guest', 'creativeLead', 'creative:lead'],
	'worship member': ['guest', 'worship', 'worship:member']
};

describe('leader pages that moved onto a team page', () => {
	for (const [who, roles] of Object.entries(KINDS))
		it(`let in ${who} exactly where the old page did`, () => {
			const theirs = MOVED.filter(([, caps]) => caps.some((c) => can(roles, c))).map(([p]) => p);
			expect(theirs.filter((p) => !guestMayOpen(p, roles, false))).toEqual([]);
		});

	it('stay shut to people with no part of them', () => {
		for (const who of ['church staff', 'editor', 'worship member'])
			for (const p of ['/my/learn/team', '/my/gear', '/my/gear/faults', '/my/gear/map', '/my/help'])
				expect(guestMayOpen(p, KINDS[who], false), `${who} ${p}`).toBe(false);
	});
});
