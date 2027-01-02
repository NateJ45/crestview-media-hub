// Where a reply to a hub email goes (docs/REFERENCE.md "Hub mail", "Reply-to"): to the leaders of
// the team the email is about, read from the hub on each send, so a change of leaders needs no
// secret changed. AV is the Setup C10 leaders, Creative the stored Creative lead rows and the old
// `creativeLead` grant, Worship the stored Worship lead rows; their Roster addresses, or the
// address on an email-kind row. Never in the repo, never logged. Sign-in has no reply-to.
import { isBareEmail } from '#lib/contact-link.js';
import { displayNames } from '#lib/service-page.js';
import type { Reader } from '#lib/announcements.js';
import { isBuiltInTeam, type TeamId } from '#lib/teams.js';
import { parseCoordinators } from './access.js';
import { getMeta, listPeople } from './db.js';

/** One of the three with leaders of their own, or the key of a team added in the hub. */
export type ReplyTeam = 'av' | 'creative' | 'worship' | (string & {});

/** At most this many reply-to addresses on one email. */
export const REPLY_LIMIT = 10;

/**
 * The team an email belongs to, from its kind, when the sender did not say. Worship for the band
 * and choir emails, Creative for shoots, kit loans and the Creative emails, none for sign-in and
 * AV for everything else (the Sunday rota emails, cover, swaps, away dates, the AV leaders' alerts).
 */
export function teamOfTag(tag: string | undefined): ReplyTeam | null {
	if (!tag || tag === 'sign-in') return null;
	if (/^(band|choir)-/.test(tag)) return 'worship';
	if (/^(shoot|creative)-/.test(tag) || tag === 'kit-due') return 'creative';
	return 'av';
}

/**
 * An event's team as a reply team: Youth social has no leaders of its own here, so AV. A team added
 * in the hub answers for itself.
 */
const REPLY_TEAM: Record<TeamId, ReplyTeam> = {
	av: 'av',
	creative: 'creative',
	worship: 'worship',
	youth: 'av'
};
export const replyTeamOf = (team: TeamId): ReplyTeam =>
	isBuiltInTeam(team) ? REPLY_TEAM[team] : team;

/**
 * The team a news post "for everyone" belongs to for one reader: AV when they do an AV job or
 * service, else Creative, else Worship, else a team added in the hub that they are
 * on, else AV (leaders and editors).
 */
export function readerTeam(r: Reader): ReplyTeam {
	if (r.jobs.size || r.services.size) return 'av';
	if (r.creative) return 'creative';
	if (r.worship) return 'worship';
	const [added] = r.teams ?? [];
	return added ?? 'av';
}

/**
 * The leaders' addresses for one team, lower-case, each once. Never throws: an error reads as
 * none, and the caller falls back to MAIL_REPLY_TO.
 */
export const teamLeadAddresses = async (db: D1Database, team: ReplyTeam): Promise<string[]> =>
	(await teamLeads(db, team)).map((l) => l.address);

/** The same leaders with their first names, '' where the Roster has none. Server only. */
export async function teamLeads(
	db: D1Database,
	team: ReplyTeam
): Promise<{ address: string; name: string }[]> {
	const out = new Map<string, string>();
	for (const l of await leadsOf(db, team))
		if (l.address && !out.has(l.address)) out.set(l.address, l.rota.split(/\s+/)[0] ?? '');
	return [...out].map(([address, name]) => ({ address, name }));
}

/**
 * Who leads a team, by first name, for a person's own screen: a leader with no address counts, and
 * one the Roster cannot name is only counted. `but` is the reader, who is never told to ask themselves.
 */
export async function teamLeadNames(
	db: D1Database,
	team: ReplyTeam,
	but = ''
): Promise<{ names: string[]; led: boolean }> {
	const leads = await leadsOf(db, team);
	const rotas = [...new Set(leads.map((l) => l.rota).filter((r) => r && r !== but))];
	const shown = displayNames(rotas, (r) => r);
	return { names: rotas.map((r) => shown.get(r) ?? ''), led: leads.length > 0 };
}

/** One leader of a team: the Roster name, the address, or both. Never throws: an error reads as none. */
async function leadsOf(
	db: D1Database,
	team: ReplyTeam
): Promise<{ rota: string; address: string }[]> {
	try {
		const people = await listPeople(db);
		const byRota = new Map(people.map((p) => [p.rota.trim().toLowerCase(), p]));
		const byMail = new Map(people.map((p) => [p.email.trim().toLowerCase(), p]));
		const out: { rota: string; address: string }[] = [];
		const add = (person: { rota: string; email: string } | undefined, typed = '') => {
			const a = (person?.email || typed).trim().toLowerCase();
			if (person || typed)
				out.push({ rota: person?.rota.trim() ?? '', address: isBareEmail(a) ? a : '' });
		};
		const rows = (r: { subject: string; kind: 'rota' | 'email' }[]) => {
			for (const x of r) {
				const k = x.subject.trim().toLowerCase();
				if (x.kind === 'email') add(byMail.get(k), k);
				else add(byRota.get(k));
			}
		};
		if (team === 'av') {
			const meta = await getMeta(db);
			for (const rota of parseCoordinators(meta?.setup?.coordinators)) add(byRota.get(rota));
		} else {
			const [members, grants] = await Promise.all([
				db
					.prepare(
						`SELECT subject, kind FROM team_members
						 WHERE team = ? AND level = 'lead' AND revoked_at IS NULL`
					)
					.bind(team)
					.all<{ subject: string; kind: 'rota' | 'email' }>(),
				team === 'creative'
					? db
							.prepare(
								`SELECT subject, kind FROM role_grants WHERE role = 'creativeLead' AND revoked_at IS NULL`
							)
							.all<{ subject: string; kind: 'rota' | 'email' }>()
					: Promise.resolve({ results: [] as { subject: string; kind: 'rota' | 'email' }[] })
			]);
			rows(members.results);
			rows(grants.results);
		}
		return out;
	} catch (e) {
		console.error('[mail] team leaders not read', (e as Error).name);
		return [];
	}
}

// A batch (the Friday reminder to the whole team) asks once a minute, not once an email.
const KEEP_MS = 60_000;
const kept = new WeakMap<D1Database, Map<ReplyTeam, { at: number; list: Promise<string[]> }>>();

/** `teamLeadAddresses`, kept for a minute per database. */
export function cachedLeadAddresses(
	db: D1Database,
	team: ReplyTeam,
	now = Date.now()
): Promise<string[]> {
	let byTeam = kept.get(db);
	if (!byTeam) kept.set(db, (byTeam = new Map()));
	const hit = byTeam.get(team);
	if (hit && now - hit.at < KEEP_MS) return hit.list;
	const list = teamLeadAddresses(db, team);
	byTeam.set(team, { at: now, list });
	return list;
}
