// Who is already serving at the same time as a place (docs/REFERENCE.md "Asking the person
// suggested"): AV, Creative and added teams' places, band seats and the choir, across every team. A
// place is a row and one of its services, never a date alone: two special services on one date are two
// rows, and clash only when they start within an hour of each other. Read only.
import { SLOT_INFO } from '#lib/admin-info.js';
import { parseServiceKey } from '#lib/band.js';
import { serviceIdOf } from '#lib/catalog.js';
import { NOT_NEEDED, type Service, type SlotKey } from '#lib/rota-types.js';
import { serviceMinutes } from '#lib/service-status.js';
import { allSlots } from '#lib/slots.js';
import { timeIn } from '#lib/special-services.js';
import { bandSeatStates, listBandServices, type BandServiceView } from './band-rota.js';
import { choirYes } from './choir.js';
import { servicesInRange } from './db.js';

export interface Place {
	/** The rota row. */
	row: string;
	/** The service on it ("Contemporary"), '' for all of it. */
	service: string;
}

const ALL = 'Both services';
const key = (p: string) => p.trim().toLowerCase();

export const avPlace = (row: Pick<Service, 'id'>, slot: SlotKey): Place => ({
	row: row.id,
	service: SLOT_INFO[slot].service === ALL ? '' : SLOT_INFO[slot].service
});

export function bandPlace(serviceKey: string): Place | null {
	const k = parseServiceKey(serviceKey);
	if (!k) return null;
	const service =
		k.kind === 'cont' ? 'Contemporary' : k.kind === 'trad' ? 'Traditional' : serviceIdOf(k.slug);
	return { row: k.serviceId, service };
}

/** The choir sings at the Traditional service; on a date with no Sunday row, at any of them. */
export const choirPlaces = (rows: Pick<Service, 'id' | 'special'>[]): Place[] => {
	const sunday = rows.filter((r) => !r.special);
	return sunday.length
		? sunday.map((r) => ({ row: r.id, service: 'Traditional' }))
		: rows.map((r) => ({ row: r.id, service: '' }));
};

type At = Place[] | ((rows: Service[]) => Place[]);

/** Everyone serving on `date` at the time of any of these places, by lower-case key. */
export const servingThen = async (db: D1Database, date: string, at: At): Promise<Set<string>> =>
	(await servingOver(db, date, date))(date, at);

/** The same for any day in a span, from one read of it. */
export async function servingOver(
	db: D1Database,
	from: string,
	to: string
): Promise<(date: string, at: At) => Set<string>> {
	const [rows, bands, choir] = await Promise.all([
		servicesInRange(db, from, to),
		listBandServices(db, from, to),
		choirYes(db, from, to)
	]);
	const states = await bandSeatStates(db, bands);
	return (date, at) =>
		onDay(
			rows.filter((r) => r.date.slice(0, 10) === date),
			bands.filter((b) => b.date === date),
			states,
			choir.filter((c) => c.date === date).map((c) => c.person),
			at
		);
}

function onDay(
	rows: Service[],
	bands: BandServiceView[],
	states: Awaited<ReturnType<typeof bandSeatStates>>,
	choir: string[],
	at: At
): Set<string> {
	const special = (row: string) => rows.find((r) => r.id === row && r.special);
	const starts = (row: string) => {
		const s = special(row);
		const t = s ? timeIn(s.note) : '';
		return t ? serviceMinutes(t) : null;
	};
	const places = typeof at === 'function' ? at(rows) : at;
	const meets = (a: Place, b: Place) => {
		// A special row is one service, whatever its places call it.
		if (a.row === b.row)
			return !!special(a.row) || !a.service || !b.service || a.service === b.service;
		const [x, y] = [starts(a.row), starts(b.row)];
		return x !== null && y !== null && Math.abs(x - y) < 60;
	};
	const clash = (p: Place | null) => !!p && places.some((q) => meets(p, q));
	const out = new Set<string>();
	for (const r of rows)
		for (const slots of [r.slots, r.teamSlots ?? {}] as Record<string, string>[])
			for (const k of slots === r.slots ? allSlots(r.slots) : (Object.keys(slots) as SlotKey[])) {
				const person = slots[k];
				if (person && person !== NOT_NEEDED && clash(avPlace(r, k))) out.add(key(person));
			}
	for (const b of bands)
		if (b.needed && clash(bandPlace(b.key)))
			for (const s of b.seats)
				if (s.person && states[`${b.key}|${s.positionId}|${s.seat}`] !== 'cant')
					out.add(key(s.person));
	if (choir.length && choirPlaces(rows).some(clash)) for (const p of choir) out.add(key(p));
	return out;
}

export const isServing = (then: ReadonlySet<string>, person: string): boolean =>
	then.has(key(person));
