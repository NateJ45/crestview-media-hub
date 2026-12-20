// How many places are still open on each service in the list at `/my/schedule` (docs/REFERENCE.md
// "Many weeks"). The numbers are the service page's own: `buildPeople` runs over rows already read,
// so AV, the band, Creative and every added team count here exactly as on the page the row opens,
// and every reader of that page sees all of them. Numbers only leave this file, never a name.
// One set of reads for every date together, kept until something they count changes.
import type { PlaceCount } from '#lib/service-page.js';
import type { Service } from '#lib/rota-types.js';
import { bandOn, bandSeatStates, bandToCome, listBandServices } from '../band-rota.js';
import { withTeamSeats } from '../db.js';
import { getHubSettings } from '../hub-settings.js';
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

/** Nobody in particular: the count is the same for everyone who may open the page. */
const ANYONE: ServiceViewer = { roles: [], rota: '', person: '', acting: false };

async function count(db: D1Database, rows: readonly Service[], today: string) {
	const days = rows.map((r) => r.date.slice(0, 10)).sort();
	const [from, to] = [days[0], days[days.length - 1]];
	const [seated, band] = await Promise.all([
		withTeamSeats(db, rows),
		getHubSettings(db).then(async (settings) => {
			if (!bandOn(settings)) return null;
			const made = await listBandServices(db, from, to);
			const [states, toCome] = await Promise.all([
				bandSeatStates(db, made),
				bandToCome(db, rows, made)
			]);
			return { services: [...made, ...toCome], states, positions: [] };
		})
	]);
	const bandOf = Map.groupBy(band?.services ?? [], (s) => s.serviceId);
	const out: Record<string, PlaceCount> = {};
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
			const n = (out[b.rowId] ??= { open: 0, total: 0 });
			n.open += b.total - b.filled;
			n.total += b.total;
		}
	}
	return out;
}

/** Places open and counted by rota row id. `rows` are the coming services the list already read. */
export async function openPlacesOn(
	db: D1Database,
	rows: readonly Service[],
	today: string
): Promise<Record<string, PlaceCount>> {
	if (!rows.length) return {};
	const key = `open-places:${today}:${rows[0].date}:${rows[rows.length - 1].date}`;
	return keptWhile(db, key, COUNTED, () => count(db, rows, today));
}
