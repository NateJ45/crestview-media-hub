// The People tab's part (docs/SERVICE-PAGE-PLAN.md section 2 "People", section 3 "Who may open it").
// Who is on each service of one date, for AV, the band and Creative, with who said yes. Read only.
//
// `buildPeople` is pure (rows in, blocks out) so every rule is tested without a database;
// `loadPeople` reads what it needs together and hands it over. What a viewer may not see is left
// out here, never hidden on the page: away names need `rota.read`, standby and learning need
// `live.follow` and an AV side, a band seat someone declined reads as open, and every name is a
// first name. An empty Photo or Video place shows whoever holds that job on the service's shoot
// (`shootCrew`, 2026-12-20): the rota and the shoot board stay two records, this only reads both.
import { can, type AnyRole } from '#lib/capabilities.js';
import { jobName, roomFor, serviceIdOf, serviceName } from '#lib/catalog.js';
import { eventTimeWords, onTeams, readableTeams, type HubEvent } from '#lib/events.js';
import { NOT_NEEDED, type Service, type Setup } from '#lib/rota-types.js';
import { shootCrew, type Shoot } from '#lib/shoots.js';
import { startOf } from '#lib/special-services.js';
import {
	PAGE_TEAMS,
	PAGE_TEAM_IDS,
	blockFolded,
	countSeats,
	displayNames,
	orderCards,
	yourTeams,
	type CardTeam,
	type EventPeople,
	type PeoplePart,
	type PersonSeat,
	type ServiceBlock,
	type TeamCard,
	type YouChip
} from '#lib/service-page.js';
import { everySeat, parseSlot, personIn, servicesOn, slotTeam, specialRoom } from '#lib/slots.js';
import { awayWhy, readsRotaReasons, type AwayWhy } from '../away-reasons.js';
import { partId, saidYes } from '../team-part.js';
import { JOBS, serviceTime, withAmPm, type ServiceName } from '#lib/team.js';
import { isDesk } from '#lib/team-pick.js';
import { addedJobTeams } from '#lib/team-reach.js';
import { TEAM_LABELS, dayPlaceUnused } from '#lib/teams.js';
import { isGuestKey } from '#lib/worship-access.js';
import {
	bandSeatStates,
	bandOn,
	ensureBandServices,
	hasBandServices,
	listBandServices,
	listPositions,
	type BandSeatState,
	type BandServiceView
} from '../band-rota.js';
import { guestNames } from '../band-names.js';
import { oncePerRequest } from '../timing.js';
import {
	confirmationsBetween,
	confirmationsFor,
	isConfirmed,
	type ConfirmationRow
} from '../confirmations.js';
import { getMeta, withTeamSeats } from '../db.js';
import { listEvents } from '../events.js';
import { listShoots } from '../shoots.js';
import { getHubSettings, youthAccountOn } from '../hub-settings.js';
import type { ServiceDay, ServiceViewer } from './context.js';

export interface PeopleInput {
	date: string;
	today: string;
	rows: Service[];
	confirms: ConfirmationRow[];
	setup: Setup | null;
	/** Null while the band rota is switched off. */
	band: {
		services: BandServiceView[];
		states: Record<string, BandSeatState>;
		positions: { id: string; name: string }[];
	} | null;
	/** Events on the date this viewer may read (already filtered). */
	events: HubEvent[];
	/** Sign-in names of guest keys (`guestNames`). */
	guests: ReadonlyMap<string, string>;
	viewer: ServiceViewer;
	/** Standby and learning: `live.follow` and an AV side. */
	showStandby: boolean;
	/** Away names: `rota.read`. */
	showAway: boolean;
	/** The date's shoots, whose crew fill an empty Photo or Video place (`shootCrew`). */
	shoots?: readonly Pick<Shoot, 'date' | 'start' | 'status' | 'claims'>[];
	/** The reasons this viewer may read, by row id and person (away-reasons.ts). */
	why?: AwayWhy;
}

/** AV side: someone who holds the booth's or the rota's roles, never worship-only or Creative-only. */
export function hasAvSide(roles: readonly AnyRole[]): boolean {
	return ['volunteer', 'coordinator', 'admin', 'av:member', 'pastor'].some((r) =>
		(roles as readonly string[]).includes(r)
	);
}

interface RawSeat {
	team: CardTeam;
	seat: PersonSeat;
}

interface RawBlock {
	rowId: string;
	id: string;
	title: string;
	time: string | null;
	room: string;
	special: boolean;
	seats: RawSeat[];
}

const BAND_KIND_SERVICE: Record<string, ServiceName | undefined> = {
	cont: 'Contemporary',
	trad: 'Traditional'
};

/** First-name and holder words for every person on the date, from the sources the page reads. */
function peopleOn(i: PeopleInput): string[] {
	const out = new Set<string>();
	for (const r of i.rows) {
		for (const k of everySeat(r)) {
			const v = personIn(r, k);
			if (v && v !== NOT_NEEDED) out.add(v);
		}
		for (const n of [r.standby, r.learning, ...r.away]) if (n) out.add(n);
	}
	for (const s of i.band?.services ?? []) for (const x of s.seats) if (x.person) out.add(x.person);
	for (const e of i.events)
		for (const role of e.roles) for (const p of role.places) if (p.person) out.add(p.person);
	for (const s of i.shoots ?? []) for (const c of s.claims) if (c.person) out.add(c.person);
	return [...out];
}

export function buildPeople(i: PeopleInput): { people: PeoplePart; you: YouChip[] } {
	const names = displayNames(peopleOn(i), (p) => (isGuestKey(p) ? (i.guests.get(p) ?? '') : p));
	const nameOf = (p: string) => (p ? (names.get(p) ?? '') : '');
	const positions = new Map((i.band?.positions ?? []).map((p) => [p.id, p.name]));
	const mineRota = i.viewer.rota;

	const raw: RawBlock[] = [];
	for (const row of i.rows) {
		const confirmed = (person: string) =>
			isConfirmed(
				row,
				person,
				i.confirms.find((c) => c.serviceId === row.id && c.person === person)
			);
		// The rota's seats (AV and Creative): by the service they are at, or the whole Sunday.
		const rota: { part: ServiceName | null; raw: RawSeat }[] = [];
		// The service's shoot crew, by job, and how many of them already sit in an empty place.
		const at = row.special ? startOf(row.note) : null;
		const crewOf = (job: string) =>
			shootCrew(i.shoots ?? [], { date: row.date, special: row.special, at }, job);
		const crewUsed = new Map<string, number>();
		for (const k of everySeat(row, row.date)) {
			const v = personIn(row, k);
			if (v === undefined || v === NOT_NEEDED || dayPlaceUnused(k, v, row.special)) continue;
			const info = parseSlot(k);
			if (!info) continue;
			const team = slotTeam(k);
			// A team added in the hub that is retired, or has no rota now, needs nobody: only who was on.
			if (v === '' && !isDesk(team) && !addedJobTeams().includes(team)) continue;
			const job = JOBS[k];
			const yes = (v: string) => (isDesk(team) ? confirmed(v) : saidYes(i.confirms, row.id, v, k));
			// Nobody on the rota, but someone took this job on the service's shoot: they are on it,
			// and taking the spot themselves is their yes.
			let crew = '';
			if (v === '' && (info.job === 'photo' || info.job === 'video')) {
				const n = crewUsed.get(info.job) ?? 0;
				crew = crewOf(info.job)[n] ?? '';
				if (crew) crewUsed.set(info.job, n + 1);
			}
			rota.push({
				part: info.part === 'day' ? null : serviceIdOf(info.part),
				raw: {
					team,
					seat: {
						key: k,
						job: jobName(job.role),
						name: nameOf(crew || v),
						mark: crew ? 'yes' : v === '' ? 'open' : yes(v) ? 'yes' : 'wait',
						you: crew ? crew === i.viewer.person : !!mineRota && v === mineRota,
						tone: job.tone,
						optional: false,
						...(crew ? { crew: true as const } : {})
					}
				}
			});
		}
		const bandFor = (match: (s: BandServiceView) => boolean): RawSeat[] =>
			(i.band?.services ?? [])
				.filter((s) => s.serviceId === row.id && s.needed && match(s))
				.flatMap((s) =>
					s.seats.map((x): RawSeat => {
						const said = i.band!.states[`${s.key}|${x.positionId}|${x.seat}`];
						// A seat someone said they can't take reads as open to everyone.
						const open = !x.person || said === 'cant';
						return {
							team: 'band',
							seat: {
								key: `band:${x.slotId}`,
								job: positions.get(x.positionId) ?? x.positionId,
								name: open ? '' : nameOf(x.person),
								mark: open ? 'open' : said === 'confirmed' ? 'yes' : 'wait',
								you: !open && x.person === i.viewer.person,
								tone: null,
								optional: x.optional
							}
						};
					})
				);

		if (row.special) {
			raw.push({
				rowId: row.id,
				id: `${row.id}:special`,
				title: row.note || 'Special service',
				time: null,
				room: specialRoom(row),
				special: true,
				seats: [...rota.map((r) => r.raw), ...bandFor(() => true)]
			});
			continue;
		}
		// A service only an added team has a place at still has its block.
		const names = new Set([
			...servicesOn(row.slots, row.date),
			...rota.flatMap((r) => r.part ?? [])
		]);
		const blocks: RawBlock[] = [...names].map((name) => {
			const time = serviceTime(i.setup, name, row.date, false);
			const kind = (['cont', 'trad'] as const).find((k) => BAND_KIND_SERVICE[k] === name);
			return {
				rowId: row.id,
				id: `${row.id}:${name}`,
				title: serviceName(name, row.date),
				time: time ? withAmPm(time) : null,
				room: roomFor(name, row),
				special: false,
				seats: [
					...rota.filter((r) => r.part === name).map((r) => r.raw),
					...(kind ? bandFor((s) => s.kind === kind) : [])
				]
			};
		});
		// Earliest first; a service with no time keeps its place after the timed ones.
		const minutes = (b: RawBlock) => (b.time ? timeMinutes(b.time) : null);
		blocks.sort((a, b) => {
			const x = minutes(a);
			const y = minutes(b);
			return x === null || y === null ? (x === null ? 1 : 0) - (y === null ? 1 : 0) : x - y;
		});
		// Photo, Video and any whole-Sunday seat belong to the day: with the first service, once.
		if (blocks.length)
			blocks[0].seats.push(...rota.filter((r) => r.part === null).map((r) => r.raw));
		raw.push(...blocks);
	}

	// The viewer's own teams: their roles, and any team they hold a seat in that day.
	const held = new Set<CardTeam>();
	for (const b of raw) for (const s of b.seats) if (s.seat.you) held.add(s.team);
	const yours = yourTeams(i.viewer.roles, held);

	const services: ServiceBlock[] = [];
	const you: YouChip[] = [];
	for (const b of raw) {
		const added = [...new Set(b.seats.map((s) => s.team))]
			.filter((t) => !(PAGE_TEAM_IDS as readonly string[]).includes(t))
			.map((id) => ({ id, label: TEAM_LABELS[id] ?? id }));
		const cards: TeamCard[] = [...PAGE_TEAMS, ...added].flatMap((t) => {
			const seats = b.seats.filter((s) => s.team === t.id).map((s) => s.seat);
			if (!seats.length) return [];
			const c = countSeats(seats);
			return [
				{
					team: t.id,
					label: t.label,
					seats,
					...c,
					yours: yours.has(t.id)
				} satisfies TeamCard
			];
		});
		if (!cards.length) continue;
		const total = cards.reduce((n, c) => n + c.total, 0);
		const filled = cards.reduce((n, c) => n + c.filled, 0);
		const yes = cards.reduce((n, c) => n + c.yes, 0);
		const mine = cards.some((c) => c.yours);
		for (const c of cards)
			for (const s of c.seats)
				// One job on both sets of a special's seats is one job to the person: one chip.
				if (
					s.you &&
					s.mark !== 'open' &&
					!you.some((y) => y.job === s.job && y.service === b.title)
				)
					you.push({
						job: s.job,
						service: b.title,
						time: b.time,
						answer: s.mark === 'yes' ? 'yes' : 'wait',
						tone: s.tone,
						...(s.crew ? { crew: true as const } : {})
					});
		services.push({
			rowId: b.rowId,
			id: b.id,
			title: b.title,
			time: b.time,
			room: b.room,
			special: b.special,
			cards: orderCards(cards),
			total,
			filled,
			yes,
			mine,
			folded: blockFolded({ total, filled, yes, mine }, i.date, i.today)
		});
	}

	const events: EventPeople[] = i.events.map((e) => ({
		id: e.id,
		title: e.title,
		time: eventTimeWords(e),
		place: e.place,
		crew: e.roles.map((r) => ({
			job: r.name,
			names: r.places.map((p) => nameOf(p.person)).filter(Boolean),
			open: Math.max(0, r.needs - r.places.length)
		}))
	}));

	const first = (pick: (r: Service) => string) =>
		[...new Set(i.rows.map(pick).filter(Boolean).map(nameOf))].join(', ');
	const away = [...new Set(i.rows.flatMap((r) => r.away))];
	const why = Object.assign({}, ...Object.values(i.why ?? {})) as Record<string, string>;
	return {
		people: {
			services,
			events,
			standby: i.showStandby ? first((r) => r.standby) : '',
			learning: i.showStandby ? first((r) => r.learning) : '',
			away: i.showAway ? { count: away.length, names: away.map(nameOf) } : null,
			...(i.showAway && Object.keys(why).length
				? { awayWhy: Object.fromEntries(Object.entries(why).map(([p, w]) => [nameOf(p), w])) }
				: {})
		},
		you
	};
}

/** "9:00 am" or "11:30 pm" to minutes after midnight, for ordering. */
function timeMinutes(words: string): number {
	const m = /^(\d{1,2}):(\d{2})\s*(am|pm)?$/i.exec(words.trim());
	if (!m) return 0;
	let h = Number(m[1]) % 12;
	if (/pm/i.test(m[3] ?? '')) h += 12;
	return h * 60 + Number(m[2]);
}

/**
 * Makes the band's services for a coming date when none exist yet, so the Band card counts the
 * same seats for every viewer. Before this only a leader opening the band desk made them, and a
 * date nobody had opened showed a Band card of a different size (or none) depending on who had
 * looked first.
 *
 * A load that writes must be safe, so: it runs only for a signed-in team member looking at their
 * own view (never a guest off the rota, never a guardian looking at a child's hub), never for a
 * past day, never with the band rota switch off, and at most once per request
 * (`oncePerRequest`). Two people opening the page at once cannot double the places:
 * `ensureBandServices` only inserts with `INSERT OR IGNORE` against the unique service key and the
 * unique (service, position, seat) index, so the second run finds them made.
 */
export async function ensureBandDay(
	db: D1Database,
	date: string,
	today: string,
	viewer: Pick<ServiceViewer, 'person' | 'acting'>
): Promise<void> {
	if (date < today || viewer.acting || isGuestKey(viewer.person)) return;
	await oncePerRequest(`band-day:${date}`, async () => {
		if (!bandOn(await getHubSettings(db))) return;
		if (await hasBandServices(db, date)) return;
		await ensureBandServices(db, date, date, 'Service page');
	});
}

/** Everything the People tab and the top of the page need, read together. */
export async function loadPeople(
	db: D1Database,
	viewer: ServiceViewer,
	day: ServiceDay
): Promise<{ people: PeoplePart; you: YouChip[] }> {
	const roles = viewer.roles as AnyRole[];
	const rows = await withTeamSeats(db, day.rows);
	// What needs only the rota rows starts now; the switches below are kept in the Worker, so what
	// waits on them starts straight after, never behind these.
	const confirmsP = Promise.all([
		confirmationsBetween(db, day.date, day.date),
		// The yeses to an added team's places are kept apart from the AV and Creative ones.
		confirmationsFor(
			db,
			rows.filter((r) => r.teamSlots).map((r) => partId(r.id))
		)
	]).then((both) => both.flat());
	// Never on a view of somebody else's hub: the reasons are for the leader signed in.
	const whyP = awayWhy(db, !viewer.acting && readsRotaReasons(roles), rows, day.today);
	confirmsP.catch(() => {}); // both are awaited below; never an unhandled rejection before that
	whyP.catch(() => {});
	const [meta, settings, youthOn] = await Promise.all([
		getMeta(db),
		getHubSettings(db),
		youthAccountOn(db)
	]);
	const teams = readableTeams(roles, youthOn);
	const band = bandOn(settings);
	const [bandServices, positions, events, shoots] = await Promise.all([
		band ? listBandServices(db, day.date, day.date) : [],
		band ? listPositions(db) : [],
		teams.length ? listEvents(db, { teams, from: day.date }) : [],
		// The same read the Shoots part makes, shared inside the request (timing.ts).
		rows.length ? listShoots(db).catch(() => []) : []
	]);
	const dayEvents = events.filter((e) => e.date.slice(0, 10) === day.date && onTeams(e, teams));
	const [confirms, why, states, guests] = await Promise.all([
		confirmsP,
		whyP,
		band ? bandSeatStates(db, bandServices) : {},
		guestNames(db, [
			...bandServices.flatMap((s) => s.seats.map((x) => x.person)),
			// Someone off the rota can take a place on a shoot: their name, not a blank place.
			...shoots.flatMap((s) => (s.date === day.date ? s.claims.map((c) => c.person) : [])),
			...dayEvents.flatMap((e) => e.roles.flatMap((r) => r.places.map((p) => p.person)))
		])
	]);
	return buildPeople({
		date: day.date,
		today: day.today,
		rows,
		confirms,
		setup: meta?.setup ?? null,
		band: band
			? {
					services: bandServices,
					states,
					positions: positions.map((p) => ({ id: p.id, name: p.name }))
				}
			: null,
		events: dayEvents,
		why,
		guests,
		viewer,
		showStandby: can(roles, 'live.follow') && hasAvSide(roles),
		showAway: can(roles, 'rota.read'),
		shoots: shoots.filter((s) => s.date === day.date)
	});
}
