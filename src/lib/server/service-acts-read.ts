// What is in one service, for its title, "Clear this service" and "Delete this service"
// (docs/REFERENCE.md "Title, clear and delete"). Read when a panel opens, never before, and read
// again when it saves: `service-acts.ts` writes. One service is always its row and its service,
// never its date alone.
import { can, type AnyRole } from '#lib/capabilities.js';
import { bandTypeOf } from '#lib/band.js';
import { placeName, serviceKeyOf, serviceName, SPECIAL_SERVICE, titleOn } from '#lib/catalog.js';
import { targetsOf } from '#lib/order-targets.js';
import { NOT_NEEDED, type Setup } from '#lib/rota-types.js';
import type { ActData, ActService, ActTeam } from '#lib/service-acts.js';
import { clockWords, splitNote, stampOf } from '#lib/service-change.js';
import { churchClock, serviceMinutes } from '#lib/service-status.js';
import { callTimeWords } from '#lib/service-times.js';
import { isSlotKey, parseSlot, servicesOn, slotTeam } from '#lib/slots.js';
import { serviceTime, type ServiceName } from '#lib/team.js';
import { TEAM_LABELS } from '#lib/teams.js';
import { bandFirst, guestNames } from './band-names.js';
import { getMeta, servicesInRange } from './db.js';
import { partId, seatTeams } from './team-part.js';
import { docsForSunday, docsOf } from './worship-docs.js';

/** The teams whose people a leader may take off. */
export const clearTeams = (roles: readonly AnyRole[], band: boolean): string[] => [
	...(['av', 'creative'] as const).filter((t) => can(roles, 'rota.edit', t)),
	...seatTeams(roles),
	...(band && can(roles, 'band.manage') ? ['band'] : [])
];

export interface ActSeat {
	slot: string;
	person: string;
	at: string;
	by: string;
	team: string;
	yes: boolean;
}
export interface ActBandSeat {
	id: number;
	key: string;
	person: string;
	version: number;
	yes: boolean;
}
export interface ActBandRow {
	service_key: string;
	call_time: string;
	rehearsal_at: string;
}
export interface ActDated {
	field: string;
	value: string;
	changed_at: string;
	changed_by: string;
}
export interface ActNote {
	team: string;
	call_time: string;
}
/** One service as it is stored. */
export interface Found {
	key: string;
	id: string;
	date: string;
	special: boolean;
	/** A service type's key; '' for a special service. */
	type: string;
	service: string;
	name: string;
	title: string;
	/** The only service left on its row. */
	alone: boolean;
	last: boolean;
	seats: ActSeat[];
	band: ActBandRow[];
	bandSeats: ActBandSeat[];
	order: { items: number; shown: boolean; version: number } | null;
	dated: ActDated[];
	/** "Be there by" times, when they are this service's alone. */
	notes: ActNote[];
	files: number;
	blocked: string;
	stamp: string;
}

/** `service_notes` keeps the band's times under "worship". */
export const noteTeam = (team: string) => (team === 'worship' ? 'band' : team);
const teamLabel = (team: string) => (team === 'band' ? 'Band' : (TEAM_LABELS[team] ?? team));

/** "Traditional: Lessons and Carols", or a special service's title in place of its name. */
export function fullName(f: Pick<Found, 'name' | 'title' | 'special'>): string {
	if (!f.title) return f.name;
	if (!f.special) return `${f.name}: ${f.title}`;
	const { time } = splitNote(f.name);
	return time ? `${f.title}, ${time}` : f.title;
}

/** A past service, or one that has started, is a record. */
function blockedWhy(date: string, time: string | null, live: boolean, now: Date): string {
	const clock = churchClock(now);
	if (date < clock.date) return 'This service is over, so it stays as it was.';
	if (live) return 'This service is being run live now.';
	if (date > clock.date) return '';
	if (!time) return 'This service is today, so it can no longer be cleared or deleted.';
	return serviceMinutes(time) <= clock.minutes
		? 'This service has started, so it can no longer be cleared or deleted.'
		: '';
}

const IN = `(SELECT value FROM json_each(?1))`;

/** Every service of a date, with everything in it. */
async function findOn(db: D1Database, date: string, now: Date): Promise<Found[]> {
	const { results: rows } = await db
		.prepare(
			`SELECT service_id AS id, special, note, standby, learning, changed_at, changed_by
			 FROM av_sundays WHERE date = ?1 AND archived_at IS NULL ORDER BY special, service_id`
		)
		.bind(date)
		.all<{
			id: string;
			special: number | string;
			note: string;
			standby: string;
			learning: string;
			changed_at: string;
			changed_by: string;
		}>();
	if (!rows.length) return [];
	const ids = JSON.stringify(rows.map((r) => r.id));
	const [seats, confirms, band, bandSeats, orders, dated, notes, runs, meta, docs, mirror] =
		await Promise.all([
			db
				.prepare(
					`SELECT service_id AS id, slot, person, changed_at AS at, changed_by AS by
					 FROM assignments WHERE service_id IN ${IN} ORDER BY slot`
				)
				.bind(ids)
				.all<{ id: string; slot: string; person: string; at: string; by: string }>(),
			db
				.prepare(
					`SELECT service_id AS id, person, slots FROM confirmations WHERE service_id IN ${IN}`
				)
				.bind(JSON.stringify(rows.flatMap((r) => [r.id, partId(r.id)])))
				.all<{ id: string; person: string; slots: string }>(),
			db
				.prepare(
					`SELECT service_key, service_id AS id, call_time, rehearsal_at FROM band_services
					 WHERE service_id IN ${IN} AND archived_at IS NULL ORDER BY service_key`
				)
				.bind(ids)
				.all<ActBandRow & { id: string }>(),
			db
				.prepare(
					`SELECT s.id, s.service_key AS key, s.person, s.version, EXISTS (
					   SELECT 1 FROM band_confirmations c WHERE c.service_key = s.service_key
					     AND c.rota = s.person AND c.archived_at IS NULL) AS yes
					 FROM band_slots s JOIN band_services v ON v.service_key = s.service_key
					 WHERE v.service_id IN ${IN} AND v.archived_at IS NULL AND s.archived_at IS NULL
					   AND s.person != '' ORDER BY s.id`
				)
				.bind(ids)
				.all<{ id: number; key: string; person: string; version: number; yes: number }>(),
			db
				.prepare(
					`SELECT service_id AS id, service, version, shared_items IS NOT NULL AS shown,
					   json_array_length(items) AS n
					 FROM service_orders WHERE service_id IN ${IN} AND archived_at IS NULL`
				)
				.bind(ids)
				.all<{ id: string; service: string; version: number; shown: number; n: number }>(),
			db
				.prepare(
					`SELECT type, field, value, changed_at, changed_by FROM date_changes
					 WHERE on_date = ?1 AND field IN ('time', 'place') ORDER BY type, field`
				)
				.bind(date)
				.all<ActDated & { type: string }>(),
			db
				.prepare(
					`SELECT service_id AS id, team, call_time FROM service_notes
					 WHERE service_id IN ${IN} AND call_time != '' ORDER BY team`
				)
				.bind(ids)
				.all<ActNote & { id: string }>(),
			db
				.prepare(`SELECT service, service_id FROM live_runs WHERE state = 'live' AND date = ?1`)
				.bind(date)
				.all<{ service: string; service_id: string }>(),
			getMeta(db),
			docsForSunday(db, date),
			servicesInRange(db, date, date)
		]);
	const targets = targetsOf(mirror);
	interface Part {
		r: (typeof rows)[number];
		special: boolean;
		own: (typeof seats.results)[number][];
		service: string;
		type: string;
	}
	const parts = rows.flatMap((r): Part[] => {
		const special = String(r.special) === '1';
		const own = seats.results.filter((s) => s.id === r.id);
		const slots = Object.fromEntries(own.map((s) => [s.slot, s.person]));
		return special
			? [{ r, special, own, service: SPECIAL_SERVICE, type: '' }]
			: servicesOn(slots, date).map((s) => ({
					r,
					special,
					own,
					service: s,
					type: serviceKeyOf(s)
				}));
	});
	return parts.map(({ r, special, own, service, type }): Found => {
		const said = (slot: string, person: string, team: string) =>
			confirms.results.some(
				(c) =>
					c.person === person &&
					c.id === (team === 'av' || team === 'creative' ? r.id : partId(r.id)) &&
					c.slots.split(',').includes(slot)
			);
		const on = (v: string) => !!v && v !== NOT_NEEDED;
		const alone = special || parts.filter((p) => p.r.id === r.id).length === 1;
		// The day's own places (Photo, Video, Standby) go with a Sunday's only service, never with one
		// of two.
		const isIts = (k: string) => {
			const part = parseSlot(k)?.part ?? 'day';
			return special || part === type || (alone && part === 'day');
		};
		const people: ActSeat[] = own
			.filter((s) => on(s.person) && isSlotKey(s.slot))
			.filter((s) => isIts(s.slot))
			.map((s) => {
				const team = slotTeam(s.slot) as string;
				const { slot, person, at, by } = s;
				return { slot, person, at, by, team, yes: said(slot, person, team) };
			});
		if (alone)
			for (const slot of ['standby', 'learning'] as const)
				if (on(r[slot]))
					people.push({
						slot,
						person: r[slot],
						at: r.changed_at,
						by: r.changed_by,
						team: 'av',
						yes: false
					});
		const bandRows = band.results.filter(
			(b) => b.id === r.id && (special || bandTypeOf(b.service_key) === type)
		);
		const keys = new Set(bandRows.map((b) => b.service_key));
		const o = orders.results.find((x) => x.id === r.id && x.service === service);
		const target = targets.find((t) => t.serviceId === r.id && t.service === service);
		const time = special
			? splitNote(r.note).time
			: serviceTime(meta?.setup as Setup | undefined, service as ServiceName, date);
		const facts = {
			key: `${r.id}|${service}`,
			id: r.id,
			date,
			special,
			type,
			service,
			name: special ? r.note || 'Special service' : serviceName(service),
			title: titleOn(special ? r.id : type, date),
			seats: people,
			band: bandRows.map(({ service_key, call_time, rehearsal_at }) => ({
				service_key,
				call_time,
				rehearsal_at
			})),
			bandSeats: bandSeats.results
				.filter((s) => keys.has(s.key))
				.map((s) => ({ ...s, yes: !!s.yes })),
			order: o ? { items: o.n, shown: !!o.shown, version: o.version } : null,
			dated: dated.results
				.filter((x) => type && x.type === type)
				.map(({ field, value, changed_at, changed_by }) => ({
					field,
					value,
					changed_at,
					changed_by
				})),
			notes: alone
				? notes.results
						.filter((n) => n.id === r.id)
						.map(({ team, call_time }) => ({ team, call_time }))
				: [],
			files: target ? docsOf(target, docs, targets).own.length : 0
		};
		return {
			...facts,
			alone,
			last: parts.length === 1,
			blocked: blockedWhy(
				date,
				time,
				runs.results.some((x) =>
					special
						? x.service_id === r.id
						: x.service === service && (!x.service_id || x.service_id === r.id)
				),
				now
			),
			// What the leader was shown before they pressed.
			stamp: stampOf(facts)
		};
	});
}

/** One service by its key, `<row id>|<service>`; null once it is deleted or gone. */
export async function findService(db: D1Database, key: string, now: Date): Promise<Found | null> {
	const at = key.indexOf('|');
	const row = await db
		.prepare(`SELECT date FROM av_sundays WHERE service_id = ?1 AND archived_at IS NULL`)
		.bind(at > 0 ? key.slice(0, at) : '')
		.first<{ date: string }>();
	if (!row) return null;
	return (await findOn(db, row.date, now)).find((f) => f.key === key) ?? null;
}

/** What clearing the times takes away, in words; each team's own times only for its leaders. */
function timesWords(f: Found, mine: readonly string[]): string[] {
	const out = f.dated.map((x) =>
		x.field === 'time'
			? `Its own start time, ${clockWords(x.value) || x.value}`
			: `Its own place, ${placeName(x.value) || 'the usual one'}`
	);
	for (const n of f.notes)
		if (mine.includes(noteTeam(n.team)))
			out.push(`${teamLabel(noteTeam(n.team))}: be there by ${callTimeWords(n.call_time)}`);
	if (mine.includes('band'))
		for (const b of f.band) {
			if (b.call_time) out.push(`Band: be there by ${callTimeWords(b.call_time)}`);
			if (b.rehearsal_at) out.push('Band: its rehearsal time');
		}
	return [...new Set(out)];
}

/** What the panels open with. Names only of the teams this leader leads. */
export async function actData(
	db: D1Database,
	roles: readonly AnyRole[],
	date: string,
	band: boolean,
	now = new Date()
): Promise<ActData> {
	const mine = clearTeams(roles, band);
	const [found, gone] = await Promise.all([
		date ? findOn(db, date, now) : [],
		db
			.prepare(
				`SELECT id, at, who, on_date, words FROM service_acts
				 WHERE kind = 'delete' AND undone_at IS NULL AND on_date >= ?1
				 ORDER BY on_date, id LIMIT 60`
			)
			.bind(churchClock(now).date)
			.all<{ id: number; at: string; who: string; on_date: string; words: string }>()
	]);
	const guests = await guestNames(
		db,
		mine.includes('band') ? found.flatMap((f) => f.bandSeats.map((s) => s.person)) : []
	);
	return {
		services: found.map((f): ActService => {
			const teams = new Map<string, { people: Map<string, string>; yes: Set<string> }>();
			const add = (team: string, person: string, shown: string, yes: boolean) => {
				const t = teams.get(team) ?? { people: new Map(), yes: new Set() };
				teams.set(team, t);
				t.people.set(person, shown);
				if (yes) t.yes.add(person);
			};
			for (const s of f.seats) add(s.team, s.person, s.person, s.yes);
			if (band)
				for (const s of f.bandSeats) add('band', s.person, bandFirst(guests, s.person), s.yes);
			return {
				key: f.key,
				name: f.name,
				title: f.title,
				blocked: f.blocked,
				order: f.order && { items: f.order.items, shown: f.order.shown },
				mayOrder: can(roles, 'worship.manage'),
				files: f.files,
				teams: [...teams].map(([team, t]): ActTeam => ({
					team,
					name: teamLabel(team),
					count: t.people.size,
					yes: t.yes.size,
					people: mine.includes(team) ? [...t.people.values()] : [],
					mine: mine.includes(team)
				})),
				times: timesWords(f, mine),
				last: f.last,
				stamp: f.stamp
			};
		}),
		deleted: gone.results.map((g) => ({
			id: g.id,
			date: g.on_date,
			name: (JSON.parse(g.words) as { name: string }).name,
			by: g.who.trim().split(/\s+/)[0] ?? '',
			at: g.at
		}))
	};
}
