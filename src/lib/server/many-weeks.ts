// Services: the loader behind `/my/schedule` (docs/REFERENCE.md "Many weeks"). Every service from the
// church's today on (or the year before it, `?when=past`), cut down by `fullRota`, for the list and By
// person; for a worship or Creative guest who is not on the rota, cut again to first names
// (`firstNamesOnly`). A leader who may change the rota also gets the Schedule desk's data (`desk`,
// streamed). The Many weeks view reads its own dates (`weeks-grid.ts`, `/my/schedule/weeks`), so
// nothing of it is here. Search params read here: `when` only (different data).
import { env } from 'cloudflare:workers';
import { can, type Capability, type LeaderTeam } from '#lib/capabilities.js';
import { firstNamesOnly, fullRota } from '#lib/full-rota.js';
import { addDays, getMeta, servicesInRange, todayIso } from '#lib/server/db.js';
import { currentTeamDay } from '#lib/server/team-sundays.js';
import { requireCan } from '#lib/server/guards.js';
import { personKey } from '#lib/server/person-key.js';
import { workspaceFor } from '#lib/server/nav-team.js';
import { scheduleDesk } from '#lib/server/schedule-desk.js';
import { serviceName } from '#lib/catalog.js';
import { servicesOn } from '#lib/slots.js';
import { serviceTime, withAmPm } from '#lib/team.js';
import { reachesAll } from '#lib/team-reach.js';
import { daysAround } from '#lib/server/service-page/index.js';
import { minutes } from '#lib/server/service-page/times.js';
import { openOn } from '#lib/server/service-page/open-places.js';
import { shootsAhead } from '#lib/server/shoots.js';
import { bandOn } from '#lib/server/band-rota.js';
import { getHubSettings } from '#lib/server/hub-settings.js';
import { seatTeams } from '#lib/server/team-part.js';
import { leadTeams } from '#lib/service-lead.js';
import type { CardTeam } from '#lib/service-page.js';

/** How far the page reads either way: a year, as far as the Sheet's own Sundays usually go. */
const WEEKS = 53;

/** Who is looking: their rota name (for "You"), and whether the names are cut to first names. */
export function viewerOf(locals: App.Locals, url: URL, cap: Capability) {
	// A Creative leader off the rota plans Creative Sundays here too (flow audit 2026-12-11): they
	// see the rota keyed by their sign-in id (no Sundays of their own) and the Creative edit desk.
	const member = can(locals.roles, 'team.enter');
	const offRotaLead = !member && can(locals.roles, 'rota.edit', 'creative');
	const guard = offRotaLead ? null : requireCan(locals, cap, url);
	const rota = member ? (guard?.rota ?? '') : offRotaLead ? personKey(locals) : '';
	const leads = can(locals.roles, 'rota.edit', 'av') || can(locals.roles, 'rota.edit', 'creative');
	return { rota, member, firstOnly: !member && !leads };
}

export async function loadManyWeeks(locals: App.Locals, url: URL, cap: Capability) {
	const who = viewerOf(locals, url, cap);
	const today = todayIso();
	// A Sunday whose services are over moves on, as on This Sunday.
	const when = url.searchParams.get('when') === 'past' ? 'past' : 'ahead';
	// One step: the services chain onto the day they start from, beside the meta read.
	const [rows, meta, days, groups, shoots] = await Promise.all([
		currentTeamDay(env.DB, today).then((from) =>
			when === 'past'
				? servicesInRange(env.DB, addDays(from, -WEEKS * 7), addDays(from, -1)).then((r) =>
						// Newest day first; services within one day keep their usual order.
						r.filter((s) => s.date < from).sort((a, b) => b.date.localeCompare(a.date))
					)
				: servicesInRange(env.DB, from, addDays(from, WEEKS * 7))
		),
		getMeta(env.DB),
		daysAround(env.DB, today),
		repeatGroups(env.DB),
		can(locals.roles, 'shoots.read') ? shootsAhead(env.DB, today) : null
	]);
	let cut = fullRota(rows, who.rota, meta?.creativeSlots ?? []);
	if (who.firstOnly) cut = firstNamesOnly(cut);
	// The places still open on each row, over every team on its service page, and for a leader which
	// jobs of their own teams those are. Only for someone who may open any of those pages, and never
	// in the past or on a child's hub.
	const counted = when === 'ahead' && !locals.actor && can(locals.roles, 'service.read');
	const [desk, open] = await Promise.all([
		editDesk(locals, who.rota, url.pathname),
		ledTeams(locals, counted).then((leads) => openOn(env.DB, counted ? rows : [], today, leads))
	]);
	return {
		when,
		me: who.rota,
		links: {
			// A first name is not a way to find a profile.
			profiles: can(locals.roles, 'team.directory') && !who.firstOnly,
			jobs: can(locals.roles, 'guides.read')
		},
		...cut,
		// The list (view=list): its month, the repeating services' own groups, each row's services and
		// times. New names only: a page opened before the list still reads every field above.
		today,
		days,
		groups,
		/** Shoots planned from today on; null for someone who may not read them. */
		shoots,
		places: open.places,
		own: open.own,
		gaps: open.gaps,
		lines: Object.fromEntries(
			rows
				.filter((r) => !r.special)
				.map((r) => [
					r.id,
					servicesOn(r.slots, r.date)
						.map((s) => ({ s, t: serviceTime(meta?.setup ?? null, s, r.date, false) }))
						.sort((a, b) => minutes(a.t && withAmPm(a.t)) - minutes(b.t && withAmPm(b.t)))
						.map(({ s, t }) => `${serviceName(s, r.date)}${t ? ` ${withAmPm(t)}` : ''}`)
				])
		) as Record<string, string[]>,
		mayMake: !locals.actor && reachesAll(locals.roles, 'services.edit'),
		// The Suggestions panel (the old Draft rota helper): `rota.draft`, the same capability the panel's
		// own read asks for. A flag only; the suggestions are read when the panel opens.
		mayDraft: can(locals.roles, 'rota.draft'),
		// Streamed: the volunteer's view never waits on it, and it is null for everyone who may not use
		// it, so nothing of the Schedule desk reaches them.
		desk: desk ? scheduleDesk(env.DB, locals.roles, today, desk, personKey(locals)) : null,
		// The band is in Many weeks now. A page opened before that still looks for this.
		band: null
	};
}

/** The teams whose places this person may fill: the same answer the service page gives. */
async function ledTeams(locals: App.Locals, counted: boolean): Promise<CardTeam[]> {
	if (!counted) return [];
	const own = seatTeams(locals.roles);
	// The switch is only read for someone it could matter to.
	const band = can(locals.roles, 'band.manage') && bandOn(await getHubSettings(env.DB));
	return [...leadTeams(locals.roles, band), ...own];
}

/** The repeating special services and the rows each has made, for the list's groups. */
async function repeatGroups(
	db: D1Database
): Promise<{ id: string; name: string; rows: string[] }[]> {
	const { results } = await db
		.prepare(
			`SELECT r.id, r.name, d.service_id AS row FROM repeats r JOIN repeat_dates d ON d.repeat_id = r.id
			 WHERE r.stopped_at IS NULL AND d.service_id != '' ORDER BY r.name, r.id`
		)
		.all<{ id: string; name: string; row: string }>();
	const out = new Map<string, { id: string; name: string; rows: string[] }>();
	for (const r of results) {
		const g = out.get(r.id) ?? { id: r.id, name: r.name, rows: [] };
		g.rows.push(r.row);
		out.set(r.id, g);
	}
	return [...out.values()];
}

/** The desk this person edits from the full rota: the team workspace they stand in when they may
 *  change its rota, else the one team they may change; null when they may change neither. */
async function editDesk(
	locals: App.Locals,
	rota: string,
	pathname: string
): Promise<LeaderTeam | null> {
	const may = (['av', 'creative'] as const).filter((t) => can(locals.roles, 'rota.edit', t));
	if (!may.length) return null;
	if (may.length === 1) return may[0];
	const ws = await workspaceFor(env.DB, { roles: locals.roles, person: rota }, pathname);
	return ws && (may as readonly string[]).includes(ws) ? (ws as LeaderTeam) : may[0];
}

/** One month for the printable page: the same cut as the full rota. */
export async function loadMonth(locals: App.Locals, url: URL, cap: Capability) {
	const who = viewerOf(locals, url, cap);
	const asked = url.searchParams.get('month') ?? '';
	const month = /^\d{4}-(0[1-9]|1[0-2])$/.test(asked) ? asked : todayIso().slice(0, 7);
	const [rows, meta] = await Promise.all([
		servicesInRange(env.DB, `${month}-01`, `${month}-31`),
		getMeta(env.DB)
	]);
	let cut = fullRota(rows, who.rota, meta?.creativeSlots ?? []);
	if (who.firstOnly) cut = firstNamesOnly(cut);
	return { month, days: cut.months.flatMap((m) => m.days) };
}

export type ManyWeeksData = Awaited<ReturnType<typeof loadManyWeeks>>;
