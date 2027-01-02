// Who leads each team, by first name, and how this reader may write to them: what the shared
// "Who can" line reads on every signed-in page (docs/DESIGN.md "Who can", src/lib/who-can.ts).
// Kept in the Worker until one of its tables changes, so it costs a page nothing (timing.ts
// `keptWhile`), and cut for each reader to what they already see elsewhere:
//   AV                      everyone signed in: those first names are on the public site
//   Creative and Worship    whoever has the team directory, which tags their leaders
//   a team made in the hub  its own leaders and the admins, as on People (people-teams.ts)
//   Youth social            never named, as the directory never names them
//   the hub's admins        whoever leads a team
import { ACTING_ROLE, can, type AnyRole } from '#lib/capabilities.js';
import { splitCoordinators } from '#lib/coordinators.js';
import { activeTeamIds, isBuiltInTeam, parseTeamRole, teamRoleOf } from '#lib/teams.js';
import type { WhoLeads } from '#lib/who-can.js';
import { isEligible, parseEmails } from './access.js';
import { leaderDoor, type ChatViewer } from './chat.js';
import { getMeta, listPeople } from './db.js';
import { listGrants } from './role-grants.js';
import { shownAddedTeams } from './people-teams.js';
import { listTeamMembers } from './team-members.js';
import { keptWhile } from './timing.js';

interface Leader {
	/** The Roster name, or the name typed for somebody off the Roster. */
	name: string;
	/** Their Roster name when a direct message can reach them (chat.ts `openDm`), else null. */
	chat: string | null;
}
type Leaders = Record<string, Leader[]>;

/** Every table `readLeaders` reads; who-leads.spec.ts fails when one is missing. */
export const LEAD_TABLES = ['meta', 'people', 'team_members', 'role_grants'] as const;

const key = (s: string) => s.trim().toLowerCase();

async function readLeaders(db: D1Database, adminEmails: string | undefined): Promise<Leaders> {
	const [meta, people, members, grants] = await Promise.all([
		getMeta(db),
		listPeople(db),
		listTeamMembers(db),
		listGrants(db)
	]);
	const byRota = new Map(people.map((p) => [key(p.rota), p]));
	const byEmail = new Map(people.filter((p) => p.email.trim()).map((p) => [key(p.email), p]));
	const out: Leaders = {};
	const add = (
		team: string,
		who: { kind: 'rota' | 'email'; subject: string; name?: string | null },
		/** An AV leader and an admin are let in whatever their Roster status (access.ts). */
		always = false
	) => {
		const p = (who.kind === 'rota' ? byRota : byEmail).get(key(who.subject));
		// A Roster name no longer on the Roster leads nothing, unless the public site still says so.
		const typed = who.kind === 'email' ? who.name : always ? who.subject : '';
		const name = (p?.rota ?? typed ?? '').trim();
		const list = (out[team] ??= []);
		if (!name || list.some((l) => key(l.name) === key(name))) return;
		const reached = !!p?.email.trim() && (always || isEligible(p) || p.creativeRota || p.bandRota);
		list.push({ name, chat: p && reached ? p.rota : null });
	};
	// AV's leaders are the Setup list, the one sign-in and the public site read (av-access.ts).
	for (const rota of splitCoordinators(meta?.setup?.coordinators))
		add('av', { kind: 'rota', subject: rota }, true);
	for (const m of members) if (m.level === 'lead' && m.team !== 'av') add(m.team, m);
	for (const g of grants) {
		const role = g.revokedAt ? null : teamRoleOf(g.role);
		const held = role ? parseTeamRole(role) : null;
		if (held?.level === 'lead' && held.team !== 'av') add(held.team, g);
	}
	for (const email of parseEmails(adminEmails))
		add('admin', { kind: 'email', subject: email }, true);
	return out;
}

const leadersOf = (db: D1Database, adminEmails: string | undefined): Promise<Leaders> =>
	keptWhile(db, 'who-leads', LEAD_TABLES, () => readLeaders(db, adminEmails));

const leadsAny = (roles: readonly AnyRole[]) =>
	roles.some((r) => r === 'admin' || r === 'coordinator' || r.endsWith(':lead'));

/** The teams (and `admin`) whose leaders this reader may be told by name. */
function shownTo(roles: readonly AnyRole[]): Set<string> {
	const inside = can(roles, 'team.directory');
	return new Set<string>([
		'av',
		...(inside ? activeTeamIds().filter((t) => isBuiltInTeam(t) && t !== 'youth') : []),
		...shownAddedTeams(roles),
		...(!roles.includes(ACTING_ROLE) && leadsAny(roles) ? ['admin'] : [])
	]);
}

/** First names, and the whole Roster name for two on one list who share a first name. */
function shortNames(list: readonly Leader[]): string[] {
	const first = (l: Leader) => l.name.split(/\s+/)[0];
	const shared = (l: Leader) => list.filter((o) => key(first(o)) === key(first(l))).length > 1;
	return list.map((l) => (shared(l) ? l.name : first(l)));
}

/** What a page may say about leaders to this reader. Never throws: an error names nobody. */
export async function whoLeads(
	db: D1Database,
	viewer: ChatViewer,
	adminEmails: string | undefined
): Promise<WhoLeads> {
	const [all, write] = await Promise.all([
		leadersOf(db, adminEmails).catch((): Leaders => ({})),
		leaderDoor(db, viewer).catch(() => null)
	]);
	const shown = shownTo(viewer.roles);
	const mine = Object.entries(all).filter(([team, list]) => shown.has(team) && list.length);
	return {
		names: Object.fromEntries(mine.map(([team, list]) => [team, shortNames(list)])),
		write,
		direct:
			write === 'direct'
				? mine.filter(([, l]) => l.some((x) => x.chat && x.chat !== viewer.key)).map(([t]) => t)
				: []
	};
}

/** The Roster names a direct note to one team's leaders goes to; none for a team not shown to them. */
export async function leadersToWrite(
	db: D1Database,
	viewer: ChatViewer,
	team: string,
	adminEmails: string | undefined
): Promise<string[]> {
	if (!shownTo(viewer.roles).has(team)) return [];
	const list = (await leadersOf(db, adminEmails))[team] ?? [];
	return list.flatMap((l) => (l.chat && l.chat !== viewer.key ? [l.chat] : []));
}
