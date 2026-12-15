// The people of a team added in the hub, for its job list (Rota setup > Jobs, "Who can do it"): its
// live Roles members who have a Roster row, by full name, the key a job's marks are kept under.
import type { TeamId } from '#lib/teams.js';
import { listPeople } from './db.js';
import { listTeamMembers } from './team-members.js';

const lower = (s: string | null | undefined) => (s ?? '').trim().toLowerCase();

export async function addedTeamPeople(
	db: D1Database,
	teams: readonly TeamId[]
): Promise<Record<TeamId, string[]>> {
	const out: Record<TeamId, string[]> = Object.fromEntries(teams.map((t) => [t, []]));
	if (!teams.length) return out;
	const [people, members] = await Promise.all([listPeople(db), listTeamMembers(db)]);
	for (const m of members) {
		if (!Object.hasOwn(out, m.team)) continue;
		const p = people.find((x) =>
			m.kind === 'rota' ? lower(x.rota) === lower(m.subject) : lower(x.email) === lower(m.subject)
		);
		if (p?.full && !out[m.team].includes(p.full)) out[m.team].push(p.full);
	}
	for (const t of teams) out[t].sort();
	return out;
}
