// What the Roles screen's Teams section, the person page and a team lead's "Your team" show,
// as pure functions over the Roster, the Training tab, the schedule and the stored rows
// (team_members), plus the read-only "What this person sees" lookup. Nothing here writes.
// A lead's view carries first names, the team and the level only: no email, no other team,
// nothing about away dates or under-18s (docs/TEAMS-PLAN.md "Team leads").
import type { Person, Service, Training } from '#lib/rota-types.js';
import {
	LEVEL_LABELS,
	knownTeamIds,
	TEAM_LABELS,
	derivedFrom,
	teamsFor,
	type DerivedSource,
	type TeamId,
	type TeamLevel
} from '#lib/teams.js';
import { previewFor, type Preview } from '#lib/team-preview.js';
import { creativeHasSundays } from '#lib/team-focus.js';
import { isEligible } from './access.js';
import { accessByEmail } from './sign-in-access.js';
import { teamFocusOnFor, youthAccountOn } from './hub-settings.js';
import { teamInputsFor, type TeamMember } from './team-members.js';
import { getShowEverything } from './nav-prefs.js';
import { todayIso } from './db.js';

const norm = (s: string) => s.trim().toLowerCase();
const first = (name: string) => name.trim().split(/\s+/)[0] ?? name;

export const SOURCE_WORDS: Record<DerivedSource, string> = {
	training: 'From the Training tab',
	schedule: 'From the schedule',
	roster: 'From the Roster (Creative rota)',
	avRota: 'On the AV rota'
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
	/** A lead's own row: the screen tags it "You". Always false on the admin screen. */
	you: boolean;
	teams: TeamChip[];
}

export type TeamViewer =
	| { mode: 'admin' }
	/** `me` is whoever is looking, so their own row can say "You" (never sent anywhere). */
	| { mode: 'lead'; teams: readonly TeamId[]; me?: { rota: string | null; email: string | null } };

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
	/** Filled with each row's shown key to its real one (`rota:<name>` or `email:<address>`), so a
	 *  lead's opaque key can be resolved on the server. Never sent to the browser. */
	refs?: Map<string, string>;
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
		for (const team of knownTeamIds()) {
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
		const v = i.viewer;
		const lead = v.mode === 'lead';
		const meRota = lead && v.me?.rota ? `rota:${norm(v.me.rota)}` : null;
		const meEmail = lead && v.me?.email ? norm(v.me.email) : null;
		const byMail = meEmail ? byEmail.get(meEmail) : undefined;
		const you =
			lead &&
			(key === meRota ||
				key === `email:${meEmail}` ||
				(!!byMail && key === `rota:${norm(byMail.rota)}`));
		const shown = lead ? `person-${rows.size + 1}` : key;
		i.refs?.set(shown, key);
		rows.set(key, {
			// A lead's keys carry no address or name: an off-Roster key is the email itself.
			key: shown,
			// An address is never a name: an off-Roster row with no stored name is "Team member".
			name: lead ? (name.includes('@') || !name.trim() ? 'Team member' : first(name)) : name,
			sub: lead ? '' : sub,
			onRoster,
			you,
			teams: chips
		});
	};

	// Roster people: derived membership only for people who are On rota, stored rows for anyone.
	for (const p of i.people) {
		const key = `rota:${norm(p.rota)}`;
		const derived =
			isEligible(p) || p.creativeRota || p.bandRota
				? derivedFrom({
						rota: p.rota,
						stored: [],
						// Only an AV Roster person is read for Training and Sundays.
						training: isEligible(p) ? (trainingOf.get(norm(p.rota)) ?? null) : null,
						services: isEligible(p) ? i.services : [],
						today: i.today,
						creativeRota: p.creativeRota,
						bandRota: p.bandRota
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

// ---------- A lead's add picker: short labels, opaque keys ----------

/** "Pat Smith" becomes "Pat S."; a one-word Roster name stays as it is. */
export function shortLabel(rota: string): string {
	const parts = rota.trim().split(/\s+/);
	return parts.length > 1 ? `${parts[0]} ${parts[parts.length - 1][0].toUpperCase()}.` : parts[0];
}

/**
 * An opaque key for a Roster person, salted with a server secret: what a lead's add form posts
 * instead of a name. The server turns it back into the Roster name (`resolvePersonKey`).
 */
export async function personKeyOf(salt: string, rota: string): Promise<string> {
	const bytes = new TextEncoder().encode(`team-pick:${salt}:${norm(rota)}`);
	const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
	return Array.from(hash.slice(0, 10), (b) => b.toString(16).padStart(2, '0')).join('');
}

export interface LeadPick {
	/** Opaque key (`personKeyOf`): never the name, never an address. */
	value: string;
	/** First name and last initial; two people who match get a number. */
	label: string;
	/** Which of the lead's own teams this person is already on, so the picker can leave them out. */
	onTeams: TeamId[];
}

/**
 * Who a team lead may add: people On rota, as first name and last initial, behind opaque keys.
 * `onTeams` names only teams the lead leads. No full name, no address leaves this function.
 */
export async function leadPeoplePick(
	i: Omit<TeamsScreenInput, 'viewer'>,
	leadTeams: readonly TeamId[],
	salt: string
): Promise<LeadPick[]> {
	const rows = teamsScreen({ ...i, viewer: { mode: 'admin' } });
	const teamsOf = new Map(
		rows.map((r) => [r.key, r.teams.map((c) => c.team).filter((t) => leadTeams.includes(t))])
	);
	const eligible = i.people
		.filter((p) => isEligible(p))
		.sort((a, b) => a.rota.localeCompare(b.rota));
	const labels = eligible.map((p) => shortLabel(p.rota));
	const seen = new Map<string, number>();
	return Promise.all(
		eligible.map(async (p, n) => {
			const base = labels[n];
			const twins = labels.filter((l) => l === base).length;
			const nth = (seen.get(base) ?? 0) + 1;
			seen.set(base, nth);
			return {
				value: await personKeyOf(salt, p.rota),
				label: twins > 1 ? `${base} (${nth})` : base,
				onTeams: teamsOf.get(`rota:${norm(p.rota)}`) ?? []
			};
		})
	);
}

/** The Roster name behind a key a lead posted, or null (not On rota, or not a key we made). */
export async function resolvePersonKey(
	people: readonly Person[],
	salt: string,
	key: unknown
): Promise<string | null> {
	const k = String(key ?? '').trim();
	if (!/^[0-9a-f]{20}$/.test(k)) return null;
	for (const p of people) {
		if (isEligible(p) && (await personKeyOf(salt, p.rota)) === k) return p.rota;
	}
	return null;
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
	// Their own "Show everything" choice and teams, read only. Someone signed in by a grant alone
	// (role guest) has no Roster name and a sign-in id key we cannot know here: the role default.
	const rota = access.role === 'guest' ? '' : access.name;
	const today = todayIso();
	const inputs = await teamInputsFor(db, { rota, email }, today);
	const teams = teamsFor({ rota, today, ...inputs });
	const showEverything = rota ? await getShowEverything(db, rota) : null;
	return {
		ok: true,
		name: access.name,
		preview: previewFor(access.roles, {
			youthOn,
			teamFocusOn,
			showEverything,
			creativeSundays: creativeHasSundays({ rota, today, ...inputs }),
			rota,
			teams
		})
	};
}
