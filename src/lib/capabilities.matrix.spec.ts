// Pins who can do what, today (docs/TEAMS-AS-DATA-AUDIT.md Part 3, slice 1). Every sign-in shape
// (each base role, grant, team role and the guardian marker, alone and in pairs) against every
// capability and every team-scoped helper, written to one committed snapshot file. Any change to
// who may do what shows up as a diff in `capabilities.matrix.snap.txt`. The snapshot is never
// updated to make a change pass: a diff means access moved, and a person reads it first.
import { describe, expect, it } from 'vitest';
import {
	ACTING_ROLE,
	CAPABILITY_NAMES,
	GRANT_ROLES,
	can,
	leadTeamsOf,
	mayLead,
	mayView,
	roleLabel,
	viewTeamsOf,
	type AnyRole,
	type Capability
} from '#lib/capabilities.js';
import { chatTeamsOf, mayManageRoom, mayReadTeamRoom } from '#lib/chat.js';
import { manageableTeams, mayManageEvent, readableTeams } from '#lib/events.js';
import { isCreativeSlot } from '#lib/rota-types.js';
import { TEAM_IDS, TEAM_ROLES } from '#lib/teams.js';
import { slotTeam } from '#lib/rota-teams.js';

const BASE: AnyRole[] = ['guest', 'volunteer', 'coordinator', 'admin'];
const SINGLES: AnyRole[] = [...BASE, ...GRANT_ROLES, ...TEAM_ROLES, ACTING_ROLE];

/** Every shape: each role alone, then every pair of two. */
const SHAPES: AnyRole[][] = [
	...SINGLES.map((r) => [r]),
	...SINGLES.flatMap((a, i) => SINGLES.slice(i + 1).map((b) => [a, b]))
];
const name = (s: readonly AnyRole[]) => s.join('+');
const TEAMS = ['av', 'creative'] as const;

const held = (roles: AnyRole[], team?: 'av' | 'creative'): Capability[] =>
	CAPABILITY_NAMES.filter((c) => can(roles, c, team));

const diff = (a: string[], b: string[]) => a.filter((x) => !b.includes(x));

function helpers(roles: AnyRole[]): string[] {
	const out: string[] = [];
	for (const t of ['av', 'creative', 'worship'] as const)
		out.push(`mayLead.${t}=${mayLead(roles, t)} mayView.${t}=${mayView(roles, t)}`);
	out.push(
		`leadTeamsOf=${leadTeamsOf(roles).join(',')} viewTeamsOf=${viewTeamsOf(roles).join(',')}`
	);
	out.push(`roleLabel=${roleLabel(roles)}`);
	for (const youth of [false, true]) {
		const y = youth ? 'youthOn' : 'youthOff';
		out.push(`${y} chatTeamsOf=${chatTeamsOf(roles, youth).join(',')}`);
		out.push(`${y} manageableTeams=${manageableTeams(roles, youth).join(',')}`);
		out.push(`${y} readableTeams=${readableTeams(roles, youth).join(',')}`);
		out.push(
			`${y} mayReadTeamRoom=` +
				TEAM_IDS.map((t) => `${t}:${mayReadTeamRoom(roles, t, youth)}`).join(',')
		);
	}
	out.push(`mayManageEvent=` + TEAM_IDS.map((t) => `${t}:${mayManageEvent(roles, t)}`).join(','));
	out.push(
		`mayManageRoom=` +
			[...TEAM_IDS, null].map((t) => `${t ?? 'everyone'}:${mayManageRoom(roles, t)}`).join(',')
	);
	return out;
}

describe('access matrix', () => {
	it('has the shapes and capabilities this snapshot expects to be sized by', () => {
		expect(SINGLES.length).toBe(20);
		expect(SHAPES.length).toBe(20 + (20 * 19) / 2);
		expect(CAPABILITY_NAMES.length).toBeGreaterThan(100);
	});

	it('every sign-in shape against every capability and team helper', async () => {
		const lines: string[] = [
			'# who may do what (capabilities.matrix.spec.ts). Never edited to make a change pass.',
			`# capabilities: ${CAPABILITY_NAMES.length}`,
			'#',
			'# Part 1: each role alone. held = every capability it holds with no team named.',
			'# "for creative" lists what changes when a page names the Creative team.'
		];
		for (const roles of SINGLES.map((r) => [r])) {
			const base = held(roles);
			lines.push('', `## ${name(roles)}`, `held(${base.length}): ${base.join(' ')}`);
			for (const t of TEAMS) {
				const h = held(roles, t);
				lines.push(`for ${t}: +[${diff(h, base).join(' ')}] -[${diff(base, h).join(' ')}]`);
			}
			lines.push(...helpers(roles));
		}
		lines.push(
			'',
			'# Part 2: each pair of roles. Only what the pair holds beyond both roles alone, and',
			'# anything either role alone holds that the pair does not (the guardian marker).'
		);
		const single = new Map(SINGLES.map((r) => [r, held([r])]));
		for (const roles of SHAPES.filter((s) => s.length === 2)) {
			const h = held(roles);
			const union = new Set([...single.get(roles[0])!, ...single.get(roles[1])!]);
			const extra = h.filter((c) => !union.has(c));
			const lost = [...union].filter((c) => !h.includes(c as Capability));
			const creative = held(roles, 'creative');
			lines.push(
				`${name(roles)}: +[${extra.join(' ')}] -[${lost.join(' ')}] creative:+[${diff(creative, h).join(' ')}] -[${diff(h, creative).join(' ')}] ${helpers(roles).join(' | ')}`
			);
		}
		await expect(lines.join('\n') + '\n').toMatchFileSnapshot('./capabilities.matrix.snap.txt');
	});

	it('the Creative seat gap: only photo and video count as Creative seats', () => {
		// Read from code and pinned (audit Part 1): a Creative job added in the hub has another key,
		// so isCreativeSlot says no and its empty seat reads as an AV gap. Slice 3 or later moves this.
		expect(isCreativeSlot('photo')).toBe(true);
		expect(isCreativeSlot('video')).toBe(true);
		expect(isCreativeSlot('day:drone:1')).toBe(false);
		expect(isCreativeSlot('day:photo:2')).toBe(false);
		expect(slotTeam('photo')).toBe('creative');
		expect(slotTeam('tradSound')).toBe('av');
	});
});
