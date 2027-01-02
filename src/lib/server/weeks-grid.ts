// Many weeks' dates across (docs/REFERENCE.md "Many weeks"). One span of dates, read with one set of
// queries however many dates it holds: never a read for each date or person. Who is on each service
// is the service page's own `buildPeople`, run once for each date over rows already read, so names,
// answers, days away and their reasons follow exactly that page's rules. The order is the copy the
// service page would show (shared order, plan, document, usual), as titles and keys only.
import { can, type AnyRole } from '#lib/capabilities.js';
import { isFirstService } from '#lib/catalog.js';
import { specialName } from '#lib/service-words.js';
import type { ServiceOrder } from '#lib/content/order.js';
import type {
	WeekDate,
	WeekOrder,
	WeekOrderFrom,
	WeekService,
	WeeksData
} from '#lib/many-weeks.js';
import { WEEKS_STEP } from '#lib/many-weeks.js';
import { orderJobs } from '#lib/order-doc.js';
import { targetsOf, type OrderTarget } from '#lib/order-targets.js';
import type { Service } from '#lib/rota-types.js';
import { leadTeams } from '#lib/service-lead.js';
import { orderFromItems, setlistIdsOf } from '#lib/service-order.js';
import type { ServiceBlock } from '#lib/service-page.js';
import { timeIn } from '#lib/special-services.js';
import { planToOrder } from '#lib/planning-center.js';
import { withReasons } from '#lib/whos-away.js';
import { isGuestKey } from '#lib/worship-access.js';
import { weekOrder } from '#lib/worship.js';
import { awayWhy, readsRotaReasons } from './away-reasons.js';
import { guestNames } from './band-names.js';
import {
	bandDates,
	bandOn,
	bandSeatStates,
	ensureBandServices,
	listBandServices,
	listPositions
} from './band-rota.js';
import { setlistKeys } from './band-setlist.js';
import { confirmationsBetween, confirmationsFor } from './confirmations.js';
import { addDays, getMeta, servicesInRange, withTeamSeats } from './db.js';
import { getHubSettings } from './hub-settings.js';
import { getUsualOrderFor, getUsualOrders } from './order-docs.js';
import { rosterName } from './own-place.js';
import { pcoPlansBetween } from './planning-center.js';
import { serviceOrdersFor, sharedOrdersFor } from './service-orders.js';
import type { ServiceViewer } from './service-page/context.js';
import { buildPeople, hasAvSide } from './service-page/people.js';
import { minutes } from './service-page/times.js';
import { openJobsFor } from './slot-offers.js';
import { partId, seatTeams } from './team-part.js';
import { docsOf, docsSince, newestOrder, weekDocs, type WorshipDoc } from './worship-docs.js';

/** The service days wanted: a few from a day on, after it or before it, or a whole span again. */
export type WeeksAsk = { from: string; to?: string } | { after: string } | { before: string };

/** The band desk makes its services this far ahead when a band leader opens it; so does this page. */
const BAND_DAYS = 8 * 7 - 1;

/** The first and last service day of what was asked for, and whether there are more either side. */
async function spanOf(db: D1Database, ask: WeeksAsk) {
	const day = `substr(date, 1, 10)`;
	const some = (where: string, dir: 'ASC' | 'DESC', at: string) =>
		db
			.prepare(
				`SELECT DISTINCT ${day} AS d FROM services WHERE ${day} ${where} ? ORDER BY d ${dir} LIMIT ?`
			)
			.bind(at, WEEKS_STEP)
			.all<{ d: string }>()
			.then((r) => r.results.map((x) => x.d).sort());
	const [days, ends] = await Promise.all([
		'before' in ask
			? some('<', 'DESC', ask.before)
			: 'after' in ask
				? some('>', 'ASC', ask.after)
				: ask.to
					? [ask.from, ask.to]
					: some('>=', 'ASC', ask.from),
		db
			.prepare(`SELECT MIN(${day}) AS lo, MAX(${day}) AS hi FROM services`)
			.first<{ lo: string | null; hi: string | null }>()
	]);
	if (!days.length) return null;
	const from = days[0];
	const to = days[days.length - 1];
	return { from, to, earlier: (ends?.lo ?? from) < from, later: (ends?.hi ?? to) > to };
}

/** A band leader's look makes the band's places, as opening the band desk does, and no further. */
async function makeBand(db: D1Database, rows: readonly Service[], today: string) {
	const last = addDays(today, BAND_DAYS);
	const days = [...new Set(rows.map((r) => r.date.slice(0, 10)))].filter(
		(d) => d >= today && d <= last
	);
	if (!days.length) return;
	const have = await bandDates(db, days[0], days[days.length - 1]);
	if (days.some((d) => !have.has(d)))
		await ensureBandServices(db, days[0], days[days.length - 1], 'Many weeks');
}

const cellOf = (from: WeekOrderFrom, order: ServiceOrder | null): WeekOrder => ({
	from,
	items: (order?.sections ?? []).flatMap((s) =>
		s.items.map((i) => ({ title: i.title, song: i.kind === 'song', key: i.key ?? '' }))
	)
});

/** Each service's order by its column key: the same copy, in the same order of preference, as `loadOrder`. */
async function ordersOn(
	db: D1Database,
	rows: readonly Service[],
	span: { from: string; to: string },
	drafts: boolean
): Promise<Map<string, WeekOrder>> {
	const ids = rows.map((r) => r.id);
	const targets = targetsOf(rows);
	const added = [...new Set(targets.map((t) => t.service))].filter(
		(s) => !isFirstService(s) && !targets.some((t) => t.special && t.service === s)
	);
	const [shared, working, docs, plans, usual, addedUsual] = await Promise.all([
		sharedOrdersFor(db, ids),
		drafts ? serviceOrdersFor(db, ids) : [],
		docsSince(db, span.from),
		pcoPlansBetween(db, span.from, span.to),
		getUsualOrders(db),
		Promise.all(added.map(async (s) => [s, await getUsualOrderFor(db, s)] as const))
	]);
	const own = working.filter((o) => !o.archivedAt && !o.shared);
	const keys = await setlistKeys(
		db,
		own.flatMap((o) => setlistIdsOf(o.items))
	);
	const usualAdded = new Map(addedUsual);
	const docsOn = Map.groupBy(
		docs.filter((d) => d.status === 'active'),
		(d) => d.sunday.slice(0, 10)
	);
	const fromDoc = (d: WorshipDoc | null | undefined) =>
		d?.parsed?.type === 'order'
			? cellOf('document', weekOrder(d.service, d.parsed, null, usual[d.service], d.text))
			: null;

	const pick = (t: OrderTarget): WeekOrder => {
		const is = (o: { serviceId: string; service: string }) =>
			o.serviceId === t.serviceId && o.service === t.service;
		const hub = shared.find(is);
		if (hub)
			return cellOf(
				'shown',
				orderFromItems(t.service, orderJobs(t.service), hub.items, hub.setlistKeys)
			);
		const draft = own.find(is);
		if (draft)
			return cellOf('draft', orderFromItems(t.service, orderJobs(t.service), draft.items, keys));
		const beside = targets.filter((x) => x.date === t.date);
		const day = docsOn.get(t.date) ?? [];
		const plan = t.special
			? beside.length === 1
				? (plans.get(t.date)?.Contemporary ?? plans.get(t.date)?.Traditional)
				: undefined
			: plans.get(t.date)?.[t.service];
		const planned = plan && planToOrder(plan);
		if (planned) return cellOf('plan', weekOrder(t.service, planned, null, usual[t.service]));
		if (t.special) {
			const d = docsOf(t, day, beside);
			return (
				fromDoc(newestOrder(d.own) ?? (d.sure ? newestOrder(d.loose) : null)) ??
				cellOf('none', null)
			);
		}
		if (!isFirstService(t.service)) {
			const u = usualAdded.get(t.service) ?? null;
			return cellOf(u ? 'usual' : 'none', u);
		}
		return (
			fromDoc(weekDocs(day.filter((d) => !d.target)).order[t.service]) ??
			cellOf('usual', usual[t.service])
		);
	};
	return new Map(targets.map((t) => [`${t.serviceId}:${t.service}`, pick(t)]));
}

export async function loadWeeks(
	db: D1Database,
	asked: ServiceViewer,
	ask: WeeksAsk,
	today: string
): Promise<WeeksData> {
	// Off the rota the name is only what someone typed, as on the service page.
	const viewer = isGuestKey(asked.person)
		? { ...asked, rota: await rosterName(db, asked.person) }
		: asked;
	const roles = viewer.roles as AnyRole[];
	const [span, settings] = await Promise.all([spanOf(db, ask), getHubSettings(db)]);
	const band = bandOn(settings);
	const leads = viewer.acting ? [] : [...leadTeams(roles, band), ...seatTeams(roles)];
	if (!span) return { dates: [], earlier: false, later: false, leads };
	const plain = await servicesInRange(db, span.from, span.to);
	if (leads.includes('band')) await makeBand(db, plain, today);
	const rows = await withTeamSeats(db, plain);
	// What they may take themselves: My Schedule's "Open to take", for the days on screen.
	const takes =
		!!viewer.rota &&
		!viewer.acting &&
		!isGuestKey(viewer.person) &&
		!(leads.includes('av') && leads.includes('creative')) &&
		span.to >= today;
	const [meta, confirms, bandServices, positions, why, orders, offers] = await Promise.all([
		getMeta(db),
		Promise.all([
			confirmationsBetween(db, span.from, span.to),
			confirmationsFor(
				db,
				rows.filter((r) => r.teamSlots).map((r) => partId(r.id))
			)
		]).then((both) => both.flat()),
		band ? listBandServices(db, span.from, span.to) : [],
		band ? listPositions(db) : [],
		awayWhy(db, !viewer.acting && readsRotaReasons(roles), rows, today),
		ordersOn(db, rows, span, can(roles, 'worship.manage') && !viewer.acting),
		takes ? openJobsFor(db, viewer.rota, today).catch(() => []) : []
	]);
	const [states, guests] = await Promise.all([
		band ? bandSeatStates(db, bandServices) : {},
		guestNames(
			db,
			bandServices.flatMap((s) => s.seats.map((x) => x.person))
		)
	]);
	const showStandby = can(roles, 'live.follow') && hasAvSide(roles);
	const showAway = can(roles, 'rota.read');
	const byDate = Map.groupBy(rows, (r) => r.date.slice(0, 10));
	const dates = [...byDate].map(([date, on]): WeekDate => {
		const ids = new Set(on.map((r) => r.id));
		const { people } = buildPeople({
			date,
			today,
			rows: on,
			confirms: confirms.filter(
				(c) => ids.has(c.serviceId) || on.some((r) => partId(r.id) === c.serviceId)
			),
			setup: meta?.setup ?? null,
			band: band
				? { services: bandServices.filter((s) => ids.has(s.serviceId)), states, positions }
				: null,
			events: [],
			guests,
			viewer,
			showStandby,
			showAway,
			// This day's rows only: a reason for another Sunday is not a reason for this one.
			why: Object.fromEntries(Object.entries(why).filter(([id]) => ids.has(id)))
		});
		const blocks = new Map(people.services.map((b) => [b.id, b]));
		const past = date < today;
		const columns = targetsOf(on).map((t): WeekService => {
			const id = `${t.serviceId}:${t.service}`;
			const b = blocks.get(id);
			blocks.delete(id);
			return columnOf(id, t, b, orders.get(id) ?? cellOf('none', null), past);
		});
		// A service only a team added in the hub has a place at has no order, and still has its column.
		for (const b of blocks.values())
			columns.push(
				columnOf(
					b.id,
					{
						serviceId: b.rowId,
						service: b.id.slice(b.rowId.length + 1),
						title: b.title,
						special: b.special
					},
					b,
					cellOf('none', null),
					past
				)
			);
		return {
			date,
			past,
			services: inOrder(columns),
			standby: people.standby,
			learning: people.learning,
			away: people.away?.count ? withReasons(people.away.names, people.awayWhy) : ''
		};
	});
	return {
		dates,
		earlier: span.earlier,
		later: span.later,
		leads,
		offers: offers.filter((j) => byDate.has(j.date.slice(0, 10)))
	};
}

function columnOf(
	id: string,
	t: Pick<OrderTarget, 'serviceId' | 'service' | 'title' | 'special'>,
	b: ServiceBlock | undefined,
	order: WeekOrder,
	past: boolean
): WeekService {
	const clock = t.special ? timeIn(t.title) : '';
	return {
		id,
		rowId: t.serviceId,
		service: t.service,
		title: clock ? specialName(t.title) : t.title,
		time: clock || (b?.time ?? ''),
		teams: (b?.cards ?? []).map((c) => ({
			team: c.team,
			label: c.label,
			yours: c.yours,
			filled: c.filled,
			total: c.total,
			seats: c.seats
		})),
		open: past ? 0 : b ? b.total - b.filled : 0,
		order
	};
}

/** Earliest first, with the services of one rota row kept side by side. */
function inOrder(list: WeekService[]): WeekService[] {
	const at = (s: WeekService) => (s.time ? minutes(s.time) : 24 * 60);
	const first = new Map<string, number>();
	for (const s of list) first.set(s.rowId, Math.min(first.get(s.rowId) ?? Infinity, at(s)));
	const rank = [...first].sort((a, b) => a[1] - b[1]).map(([id]) => id);
	return [...list].sort((a, b) => rank.indexOf(a.rowId) - rank.indexOf(b.rowId) || at(a) - at(b));
}
