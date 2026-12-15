// The people of a team added in the hub, for its job list (Rota setup > Jobs, "Who can do it"): its
// live Roles members who have a Roster row, by full name, the key a job's marks are kept under.
import type { Person } from '#lib/rota-types.js';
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

/** Opens their own home (`/my`), where a seat is seen and answered: on the AV, Creative or band rota. */
const seesHome = (p: Person): boolean =>
	p.status.trim().toLowerCase() === 'on rota' || !!p.creativeRota || !!p.bandRota;

/**
 * Who can be put in a seat of this team's job: its people on the Roster, not past their last day,
 * marked Training or Trained for it. The one list the page offers and the write accepts. Someone on
 * none of the three rotas signs in with no home page, so a seat would never reach them: they are in
 * `unseen`, named on the page and never offered (docs/TEAMS-AS-DATA-AUDIT.md slice 6).
 */
export function seatPool(
	people: readonly Person[],
	members: readonly string[],
	marks: ReadonlyMap<string, string>,
	today: string
): { can: Person[]; unseen: Person[] } {
	const trained = people.filter(
		(p) =>
			members.includes(p.full) &&
			(!p.until || p.until >= today) &&
			/^train/i.test((marks.get(p.full.trim()) ?? '').trim())
	);
	return { can: trained.filter(seesHome), unseen: trained.filter((p) => !seesHome(p)) };
}
