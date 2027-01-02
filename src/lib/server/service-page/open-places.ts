// What is still open on each service in the list at `/my/schedule` (docs/REFERENCE.md "Many
// weeks"): how many places, for everyone who may open the page the row opens, and for a leader which
// jobs of their own teams, so the list can fill them in place. Both are the service page's own:
// `buildPeople` runs over rows already read, so AV, the band, Creative and every added team count
// here exactly as on that page. One set of reads for every date together, kept until something they
// count changes; the kept copy is cut down to what a viewer may see on the way out (`openOn`).
import { firstNames, bandPlace, type OpenJob, type OpenLine } from '#lib/open-jobs.js';
import { serviceKeyOf } from '#lib/catalog.js';
import {
	countSeats,
	type CardTeam,
	type PlaceCount,
	type ServiceBlock
} from '#lib/service-page.js';
import type { Service } from '#lib/rota-types.js';
import { parseSlot } from '#lib/slots.js';
import { bandFirst, guestNames } from '../band-names.js';
import {
	bandOn,
	bandSeatStates,
	bandToCome,
	listBandServices,
	listPositions,
	type BandServiceView
} from '../band-rota.js';
import { addDays, withTeamSeats } from '../db.js';
import { getHubSettings } from '../hub-settings.js';
import { declinesFor, requestsFor } from '../requests.js';
import { keptWhile } from '../timing.js';
import type { ServiceViewer } from './context.js';
import { buildPeople } from './people.js';

/** Every table the count reads, and those the names and numbers of jobs come from. */
const COUNTED = [
	'services',
	'away',
	'documents',
	'places',
	'service_types',
	'service_changes',
	'date_changes',
	'jobs',
	'type_jobs',
	'teams',
	'team_features',
	'band_services',
	'band_slots',
	'band_confirmations',
	'band_declines'
] as const;

/** How far ahead the list names what is open. Further off it only says how many. */
export const NAMED_DAYS = 56;

/** Nobody in particular: the count is the same for everyone who may open the page. */
const ANYONE: ServiceViewer = { roles: [], rota: '', person: '', acting: false };

/** An open job as it is kept: `cant` holds the band's own keys, never sent as they are. */
interface KeptJob extends OpenJob {
	cant: string[];
}
interface Kept {
	places: Record<string, PlaceCount>;
	/** The same counts by team. */
	teams: Record<string, Record<string, PlaceCount>>;
	lines: Record<string, { at: string; jobs: KeptJob[] }[]>;
}

async function count(db: D1Database, rows: readonly Service[], today: string): Promise<Kept> {
	const days = rows.map((r) => r.date.slice(0, 10)).sort();
	const [from, to] = [days[0], days[days.length - 1]];
	const [seated, band] = await Promise.all([
		withTeamSeats(db, rows),
		getHubSettings(db).then(async (settings) => {
			if (!bandOn(settings)) return null;
			const [made, positions] = await Promise.all([
				listBandServices(db, from, to),
				listPositions(db)
			]);
			const [states, toCome] = await Promise.all([
				bandSeatStates(db, made),
				bandToCome(db, rows, made)
			]);
			return { services: [...made, ...toCome], states, positions };
		})
	]);
	const bandOf = Map.groupBy(band?.services ?? [], (s) => s.serviceId);
	const named = addDays(today, NAMED_DAYS);
	const out: Kept = { places: {}, teams: {}, lines: {} };
	for (const [date, on] of Map.groupBy(seated, (r) => r.date.slice(0, 10))) {
		const { people } = buildPeople({
			date,
			today,
			rows: on,
			confirms: [],
			setup: null,
			band: band && { ...band, services: on.flatMap((r) => bandOf.get(r.id) ?? []) },
			events: [],
			guests: new Map(),
			viewer: ANYONE,
			showStandby: false,
			showAway: false
		});
		for (const b of people.services) {
			const n = (out.places[b.rowId] ??= { open: 0, total: 0 });
			n.open += b.total - b.filled;
			n.total += b.total;
			const teams = (out.teams[b.rowId] ??= {});
			for (const c of b.cards) {
				const { filled, total } = countSeats(c.seats);
				const t = (teams[c.team] ??= { open: 0, total: 0 });
				t.open += total - filled;
				t.total += total;
			}
		}
		if (date > named) continue;
		for (const [rowId, blocks] of Map.groupBy(people.services, (b) => b.rowId)) {
			const lines = linesOf(blocks, bandOf.get(rowId) ?? [], band?.states ?? {});
			if (lines.length) out.lines[rowId] = lines;
		}
	}
	return out;
}

/** One rota row's open jobs by service, then those for the whole day. */
function linesOf(
	blocks: readonly ServiceBlock[],
	band: readonly BandServiceView[],
	states: Readonly<Record<string, string>>
): Kept['lines'][string] {
	const lines = new Map<string, KeptJob[]>();
	const add = (at: string, team: CardTeam, job: string, key: string, cant: string) => {
		const jobs = lines.get(at) ?? [];
		lines.set(at, jobs);
		let j = jobs.find((x) => x.team === team && x.job === job);
		if (!j) jobs.push((j = { team, job, keys: [], cant: [] }));
		j.keys.push(key);
		if (cant) j.cant.push(cant);
	};
	const whole: Parameters<typeof add>[] = [];
	for (const b of blocks) {
		const kind = serviceKeyOf(b.id.slice(b.rowId.length + 1));
		for (const c of b.cards)
			for (const s of c.seats) {
				if (s.mark !== 'open' || s.optional) continue;
				if (c.team !== 'band') {
					const day = !b.special && parseSlot(s.key)?.part === 'day';
					if (day) whole.push(['All day', c.team, s.job, s.key, '']);
					else add(b.title, c.team, s.job, s.key, '');
					continue;
				}
				for (const v of band) {
					if (!b.special && v.kind !== kind) continue;
					const x = v.seats.find((seat) => `band:${seat.slotId}` === s.key);
					if (!x) continue;
					const no = states[`${v.key}|${x.positionId}|${x.seat}`] === 'cant' ? x.person : '';
					add(b.title, c.team, s.job, bandPlace(v.key, x.positionId, x.seat), no);
					break;
				}
			}
	}
	for (const w of whole) add(...w);
	const out = [...lines].map(([at, jobs]) => ({ at, jobs }));
	// The row above already names its one service.
	if (blocks.length === 1 && out.length === 1) out[0].at = '';
	return out;
}

const kept = (db: D1Database, rows: readonly Service[], today: string): Promise<Kept> =>
	keptWhile(db, `open-places:${today}:${rows[0].date}:${rows[rows.length - 1].date}`, COUNTED, () =>
		count(db, rows, today)
	);

/** Places open and counted by rota row id. `rows` are the coming services the list already read. */
export async function openPlacesOn(
	db: D1Database,
	rows: readonly Service[],
	today: string
): Promise<Record<string, PlaceCount>> {
	return rows.length ? (await kept(db, rows, today)).places : {};
}

/**
 * The counts, the same counts of only the teams in `leads` (`leadTeams`, `seatTeams`), and by rota
 * row id those teams' open jobs for the next eight weeks, each with the first name of whoever said
 * they can't or has been asked. Nobody else's team is in the last two, and they are empty for anyone
 * who leads none.
 */
export async function openOn(
	db: D1Database,
	rows: readonly Service[],
	today: string,
	leads: readonly CardTeam[]
): Promise<{
	places: Record<string, PlaceCount>;
	own: Record<string, PlaceCount>;
	gaps: Record<string, OpenLine[]>;
}> {
	if (!rows.length) return { places: {}, own: {}, gaps: {} };
	if (!leads.length) return { places: await openPlacesOn(db, rows, today), own: {}, gaps: {} };
	const named = addDays(today, NAMED_DAYS);
	const ids = rows.filter((r) => r.date.slice(0, 10) <= named).map((r) => r.id);
	const rota = leads.some((t) => t !== 'band');
	const [{ places, teams, lines }, said, asks] = await Promise.all([
		kept(db, rows, today),
		rota ? declinesFor(db, ids) : null,
		rota ? requestsFor(db, ids) : []
	]);
	const cant = leads.includes('band')
		? Object.values(lines).flatMap((l) => l.flatMap((x) => x.jobs.flatMap((j) => j.cant)))
		: [];
	const guests = await guestNames(db, cant);
	const askedFor = (rowId: string, slot: string) => {
		const last = asks.filter((a) => a.serviceId === rowId && a.slot === slot).at(-1);
		return last && (last.status === 'open' || last.status === 'answering') ? last.asked : '';
	};
	const own: Record<string, PlaceCount> = {};
	for (const [rowId, by] of Object.entries(teams)) {
		own[rowId] = { open: 0, total: 0 };
		for (const t of leads) {
			own[rowId].open += by[t]?.open ?? 0;
			own[rowId].total += by[t]?.total ?? 0;
		}
	}
	const gaps: Record<string, OpenLine[]> = {};
	for (const [rowId, all] of Object.entries(lines)) {
		const mine = all.flatMap(({ at, jobs }): OpenLine[] => {
			const led = jobs.filter((j) => leads.includes(j.team));
			if (!led.length) return [];
			return [
				{
					at,
					jobs: led.map(({ team, job, keys, cant: band }): OpenJob => {
						const asked = keys.map((k) => askedFor(rowId, k));
						const no = [
							...band.map((p) => bandFirst(guests, p)),
							...keys.flatMap((k) => said?.get(`${rowId}:${k}`)?.person ?? [])
						];
						return {
							team,
							job,
							keys,
							...(no.length ? { no: firstNames(no) } : {}),
							...(asked.every(Boolean) ? { asked: firstNames(asked) } : {})
						};
					})
				}
			];
		});
		if (mine.length) gaps[rowId] = mine;
	}
	return { places, own, gaps };
}
