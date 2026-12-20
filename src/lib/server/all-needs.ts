// Needs you across teams (flow audit 2026-12-11, package 5; team-queue.ts has the pure parts).
// - `ledTeams`: the teams a person leads, in desk order: AV, Creative, and Worship while the band
//   rota is on. Someone with two or more gets the All teams view.
// - `worshipItems`: the Worship workspace's Needs you rows (band.manage only).
// - `otherDesks`: the rows of every desk a person leads apart from the page's own, for the merge.
// Reads only; never throws (a desk that fails to load is left out, not an error page).
import { can, mayLead, type AnyRole } from '#lib/capabilities.js';
import type { QueueItem, QueueTeam } from '#lib/admin-queue.js';
import { worshipQueue } from '#lib/team-queue.js';
import { needsShort, SERVICE_KIND_LABELS, isServiceKind } from '#lib/band.js';
import { fmtDay } from '#lib/admin-format.js';
import { finishedToday, specialOver } from '#lib/service-day.js';
import { getHubSettings } from './hub-settings.js';
import { bandForQueue, bandOn, listPositions } from './band-rota.js';
import { leaderInbox } from './band-member.js';
import { worshipSignups } from './bring-in.js';
import { addDays, getMeta, servicesInRange } from './db.js';
import { creativeDesk } from './creative-desk.js';
import type { ChatViewer } from './chat.js';

/** The teams this person leads (never a pastor's view-only access), in desk order. */
export async function ledTeams(db: D1Database, roles: readonly AnyRole[]): Promise<QueueTeam[]> {
	const out: QueueTeam[] = [];
	if (mayLead(roles, 'av') && can(roles, 'rota.read', 'av')) out.push('av');
	if (mayLead(roles, 'creative') && can(roles, 'rota.read', 'creative')) out.push('creative');
	// The worship lead's own role, or an admin: whoever runs the band desk (band.manage).
	if (can(roles, 'band.manage') && bandOn(await getHubSettings(db).catch(() => null)))
		out.push('worship');
	return out;
}

const kindLabel = (kind: string, name: string) =>
	kind === 'special' && name ? name : isServiceKind(kind) ? SERVICE_KIND_LABELS[kind] : 'Band';

/** The Worship workspace's Needs you (band.manage while the band rota is on), else none. */
export async function worshipItems(
	db: D1Database,
	roles: readonly AnyRole[],
	today: string,
	now = Date.now()
): Promise<QueueItem[]> {
	if (!can(roles, 'band.manage')) return [];
	try {
		const at = new Date(now);
		const [short, inbox, positions, signups, days, meta] = await Promise.all([
			bandForQueue(db, true, today, addDays(today, 20), at),
			leaderInbox(db, today, at),
			listPositions(db),
			// The one read of new worship sign-ups (bring-in.ts), with names: Needs you is leaders only.
			worshipSignups(db, 50, { names: true }),
			servicesInRange(db, today, addDays(today, 13)).catch(() => []),
			getMeta(db)
		]);
		// The next service day moves on once today's services are over, as the rest of Needs you does.
		const next = days.filter((s) => !finishedToday(at, s, meta?.setup) && !specialOver(at, s));
		// bandForQueue answers [] while the band rota is off; so does everything here then.
		if (!bandOn(await getHubSettings(db))) return [];
		const pos = new Map(positions.map((p) => [p.id, p.name]));
		const position = (id: string) => pos.get(id) ?? 'A seat';
		return worshipQueue({
			nextDate: next[0]?.date?.slice(0, 10) ?? short[0]?.date ?? null,
			short: short.map((r) => ({
				date: r.date,
				day: fmtDay(r.date),
				label: kindLabel(r.kind, r.name),
				needs: needsShort(r.words),
				words: r.words
			})),
			declines: inbox.declines.map((d) => ({
				date: d.date,
				day: fmtDay(d.date),
				first: d.first,
				position: position(d.positionId)
			})),
			offers: inbox.offers.map((o) => ({
				date: o.date,
				day: fmtDay(o.date),
				first: o.first,
				position: position(o.positionId)
			})),
			swaps: inbox.swaps.map((w) => ({
				id: w.id,
				day: fmtDay(w.date),
				first: w.first,
				withFirst: w.withFirst,
				withDay: fmtDay(w.withDate)
			})),
			signups: signups.map((e) => ({
				id: String(e.id),
				name: e.name ?? '',
				job: e.jobs,
				when: e.at
			})),
			now
		});
	} catch {
		return [];
	}
}

/**
 * Every desk this person leads apart from `here`, for the All teams merge (team-queue.ts
 * `mergeDesks`). Empty for someone who leads one team. `av` is the AV desk's own row builder
 * (rail.ts `needsItems`), passed in so this module does not import the rail.
 */
export async function otherDesks(
	db: D1Database,
	roles: readonly AnyRole[],
	viewer: ChatViewer,
	today: string,
	here: QueueTeam,
	av: () => Promise<QueueItem[]>,
	/** Rows the caller has read already, so a desk is never read twice in one request. */
	known: Partial<Record<QueueTeam, () => Promise<QueueItem[]>>> = {}
): Promise<{ team: QueueTeam; items: QueueItem[] }[]> {
	const teams = await ledTeams(db, roles);
	if (teams.length < 2) return [];
	return Promise.all(
		teams
			.filter((t) => t !== here)
			.map(async (t) => ({
				team: t,
				items: await (known[t]?.() ?? deskItems(db, roles, viewer, today, t, av))
			}))
	);
}

/** One desk's Needs you rows; [] when they fail to load. */
export function deskItems(
	db: D1Database,
	roles: readonly AnyRole[],
	viewer: ChatViewer,
	today: string,
	team: QueueTeam,
	av: () => Promise<QueueItem[]>
): Promise<QueueItem[]> {
	const p =
		team === 'av'
			? av()
			: team === 'creative'
				? creativeDesk(db, roles, viewer, today, fmtDay).then((d) => d.items)
				: worshipItems(db, roles, today);
	return p.catch(() => []);
}
