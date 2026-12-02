// What the Roles screen's Teams section, the person page and a team lead's "Your team" show,
// as pure functions over the Roster, the Training tab, the schedule and the stored rows
// (team_members), plus the read-only "What this person sees" lookup. Nothing here writes.
// A lead's view carries first names, the team and the level only: no email, no other team,
// nothing about away dates or under-18s (docs/TEAMS-PLAN.md "Team leads").
import type { Person, Service, Training } from '#lib/rota-types.js';
import {
	LEVEL_LABELS,
	TEAM_IDS,
	TEAM_LABELS,
	derivedFrom,
	type DerivedSource,
	type TeamId,
	type TeamLevel
} from '#lib/teams.js';
import { previewFor, type Preview } from '#lib/team-preview.js';
import { isEligible } from './access.js';
import { accessByEmail } from './sign-in-access.js';
import { teamFocusOnFor, youthAccountOn } from './hub-settings.js';
import type { TeamMember } from './team-members.js';

const norm = (s: string) => s.trim().toLowerCase();
const first = (name: string) => name.trim().split(/\s+/)[0] ?? name;

export const SOURCE_WORDS: Record<DerivedSource, string> = {
	training: 'From the Training tab',
	schedule: 'From the schedule'
};

export interface TeamChip {
	team: TeamId;
	teamLabel: string;
	/** The level held (the higher of a stored row and the derived member). */
	level: TeamLevel;
	levelLabel: string;
	/** The Sheet makes them a member (read only: change the Sheet to change it). */
	derivedFrom: string[];
	/** The stored row behind it, when there is one (its id is what Remove and the picker send). */
	stored: { id: number; level: TeamLevel; source: string } | null;
}

export interface TeamPersonRow {
	/** `rota:<name>` or `email:<address>`: stable for one person on this screen. */
	key: string;
	/** The Roster name, or the name typed for someone off the Roster (first name only for a lead). */
	name: string;
	/** An off-Roster person's email (admin screen only); empty otherwise. */
	sub: string;
	onRoster: boolean;
	teams: TeamChip[];
}

export type TeamViewer = { mode: 'admin' } | { mode: 'lead'; teams: readonly TeamId[] };

export interface TeamsScreenInput {
	people: readonly Person[];
	training: readonly Training[];
	/** Schedule rows from `derivedSince(today)` onward. */
	services: readonly Pick<Service, 'date' | 'slots'>[];
	/** Live stored rows (listTeamMembers). */
	stored: readonly TeamMember[];
	today: string;
	youthOn: boolean;
	viewer: TeamViewer;
}

/**
 * One row per person who is on at least one team, derived (Training tab, schedule) and stored
 * together. An admin sees every team and each off-Roster person's email; a lead sees only the
 * teams they lead, first names, and no email. Youth rows are left out while the setting is off.
 */
export function teamsScreen(i: TeamsScreenInput): TeamPersonRow[] {
	const visible = (t: TeamId) =>
		(i.youthOn || t !== 'youth') && (i.viewer.mode === 'admin' || i.viewer.teams.includes(t));
	const byRota = new Map(i.people.map((p) => [norm(p.rota), p]));
	const byEmail = new Map(i.people.filter((p) => p.email.trim()).map((p) => [norm(p.email), p]));
	const trainingOf = new Map(i.training.map((t) => [norm(t.name), t]));

	// Stored rows grouped by person: a Roster person by name or email, anyone else by email.
	const stored = new Map<string, TeamMember[]>();
	const names = new Map<string, string>();
	const emails = new Map<string, string>();
	const keep = (key: string, m: TeamMember, name: string, email: string) => {
		stored.set(key, [...(stored.get(key) ?? []), m]);
		if (!names.has(key) || m.name) names.set(key, name);
		emails.set(key, email);
	};
	for (const m of i.stored) {
		const p = m.kind === 'rota' ? byRota.get(m.subject) : byEmail.get(m.subject);
		if (p) keep(`rota:${norm(p.rota)}`, m, p.rota, '');
		else if (m.kind === 'email') keep(`email:${m.subject}`, m, m.name ?? m.subject, m.subject);
		else keep(`rota:${m.subject}`, m, m.subject, '');
	}

	const rows = new Map<string, TeamPersonRow>();
	const chipsOf = (
		derived: Map<TeamId, DerivedSource[]>,
		mine: readonly TeamMember[]
	): TeamChip[] => {
		const out: TeamChip[] = [];
		for (const team of TEAM_IDS) {
			if (!visible(team)) continue;
			const rows = mine.filter((m) => m.team === team);
			const lead = rows.find((m) => m.level === 'lead');
			const row = lead ?? rows[0] ?? null;
			const sources = derived.get(team) ?? [];
			if (!row && !sources.length) continue;
			const level: TeamLevel = row?.level ?? 'member';
			out.push({
				team,
				teamLabel: TEAM_LABELS[team],
				level,
				levelLabel: LEVEL_LABELS[level],
				derivedFrom: sources.map((s) => SOURCE_WORDS[s]),
				stored: row ? { id: row.id, level: row.level, source: row.source } : null
			});
		}
		return out;
	};
	const put = (key: string, name: string, sub: string, onRoster: boolean, chips: TeamChip[]) => {
		if (!chips.length) return;
		const lead = i.viewer.mode === 'lead';
		rows.set(key, {
			// A lead's keys carry no address or name: an off-Roster key is the email itself.
			key: lead ? `person-${rows.size + 1}` : key,
			name: lead ? first(name) : name,
			sub: lead ? '' : sub,
			onRoster,
			teams: chips
		});
	};

	// Roster people: derived membership only for people who are On rota, stored rows for anyone.
	for (const p of i.people) {
		const key = `rota:${norm(p.rota)}`;
		const derived = isEligible(p)
			? derivedFrom({
					rota: p.rota,
					stored: [],
					training: trainingOf.get(norm(p.rota)) ?? null,
					services: i.services,
					today: i.today
				})
			: new Map<TeamId, DerivedSource[]>();
		put(key, p.rota, '', true, chipsOf(derived, stored.get(key) ?? []));
		stored.delete(key);
	}
	// Whoever is left: stored rows for people not on the Roster at all.
	for (const [key, mine] of stored) {
		put(key, names.get(key) ?? key, emails.get(key) ?? '', false, chipsOf(new Map(), mine));
	}
	return [...rows.values()].sort(
		(a, b) => Number(!a.onRoster) - Number(!b.onRoster) || a.name.localeCompare(b.name)
	);
}

/** One person's teams (for the person page), the same rules as the screen, admin view. */
export function teamsOfPerson(i: Omit<TeamsScreenInput, 'viewer'>, rota: string): TeamChip[] {
	const key = `rota:${norm(rota)}`;
	return teamsScreen({ ...i, viewer: { mode: 'admin' } }).find((r) => r.key === key)?.teams ?? [];
}

/** People a lead or admin may choose to add: those On rota, by name. */
export function addablePeople(people: readonly Person[]): { value: string; label: string }[] {
	return people
		.filter((p) => isEligible(p))
		.map((p) => ({ value: p.rota, label: p.rota }))
		.sort((a, b) => a.label.localeCompare(b.label));
}

// ---------- "What this person sees": read only ----------

export type PreviewResult =
	| { ok: true; name: string; preview: Preview }
	| { ok: false; name: string; reason: 'cannot-sign-in' | 'no-email' };

/**
 * The frame this email address would get now: the same `accessByEmail` the sign-in and every
 * request use, then `previewFor`. Reads only; the address never leaves this function.
 */
export async function previewByEmail(
	db: D1Database,
	name: string,
	email: string,
	adminEmails: string | undefined
): Promise<PreviewResult> {
	if (!email.trim()) return { ok: false, name, reason: 'no-email' };
	const access = await accessByEmail(db, email, adminEmails);
	if (!access) return { ok: false, name, reason: 'cannot-sign-in' };
	const [youthOn, teamFocusOn] = await Promise.all([youthAccountOn(db), teamFocusOnFor(db)]);
	return {
		ok: true,
		name: access.name,
		preview: previewFor(access.roles, { youthOn, teamFocusOn })
	};
}
