// The worship band rota, pure part (no D1, no clock). Positions, the usual band for a kind of
// service, skill levels, the minimum-band check and the service key. The tables and every write
// are server/band-rota.ts. Words are neutral: a gap is "Not yet", never red.

import { ADDED_SERVICE_KEY, findService, serviceName, type Catalog } from './catalog.js';
import { covers, type AwayRow } from '#lib/away-dates.js';

export const POSITION_KINDS = ['lead', 'voice', 'instrument'] as const;
export type PositionKind = (typeof POSITION_KINDS)[number];
export const isPositionKind = (v: unknown): v is PositionKind =>
	POSITION_KINDS.includes(v as PositionKind);

export interface BandPosition {
	/** Permanent: seats, skills and templates point at it. */
	id: string;
	name: string;
	kind: PositionKind;
	sort: number;
}

/** The starting list. A `band_positions` row of the same id replaces one; a new id adds one. */
export const DEFAULT_POSITIONS: readonly BandPosition[] = [
	{ id: 'leader', name: 'Worship leader', kind: 'lead', sort: 10 },
	{ id: 'lead-vocal', name: 'Lead vocal', kind: 'voice', sort: 20 },
	{ id: 'vocals', name: 'Vocals', kind: 'voice', sort: 30 },
	{ id: 'keys', name: 'Piano/Keys', kind: 'instrument', sort: 40 },
	{ id: 'acoustic', name: 'Acoustic guitar', kind: 'instrument', sort: 50 },
	{ id: 'electric', name: 'Electric guitar', kind: 'instrument', sort: 60 },
	{ id: 'bass', name: 'Bass', kind: 'instrument', sort: 70 },
	{ id: 'drums', name: 'Drums', kind: 'instrument', sort: 80 },
	{ id: 'organ', name: 'Organ', kind: 'instrument', sort: 90 },
	{ id: 'other', name: 'Other instrument', kind: 'instrument', sort: 100 }
];

/** Position ids that count as the rhythm of the band for the minimum check. */
export const RHYTHM_POSITION_IDS: readonly string[] = ['keys', 'acoustic', 'organ'];

export const SERVICE_KINDS = ['cont', 'trad', 'special'] as const;
export type ServiceKind = (typeof SERVICE_KINDS)[number];
export const isServiceKind = (v: unknown): v is ServiceKind =>
	SERVICE_KINDS.includes(v as ServiceKind);

export const SERVICE_KIND_LABELS: Record<ServiceKind, string> = {
	get cont() {
		return serviceName('Contemporary');
	},
	get trad() {
		return serviceName('Traditional');
	},
	special: 'Special service'
};

export interface TemplateRow {
	positionId: string;
	needed: number;
	optional: boolean;
}

/**
 * The usual band for each kind of service. Traditional needs no band by default (the organ and
 * choir are not on this rota) and a special service is chosen per service, so both start empty.
 */
export const SKILL_LEVELS = ['learning', 'plays', 'leads'] as const;
export type SkillLevel = (typeof SKILL_LEVELS)[number];
export const isSkillLevel = (v: unknown): v is SkillLevel => SKILL_LEVELS.includes(v as SkillLevel);
export const SKILL_LABELS: Record<SkillLevel, string> = {
	learning: 'Learning',
	plays: 'Plays',
	leads: 'Leads'
};

/** The key of a band service: `<av service id>:<cont|trad|special-slug>`. */
export function serviceKey(serviceId: string, kind: ServiceKind, specialName = ''): string {
	if (kind !== 'special') return `${serviceId}:${kind}`;
	const slug = specialName
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-+|-+$/g, '')
		.slice(0, 40);
	return `${serviceId}:special-${slug || 'service'}`;
}

/**
 * The name a band service shows. An added service's row is kept as a `special` one under
 * `<service id>:special-<type key>`, so it follows a rename in Rota setup.
 */
export function bandServiceName(key: string, name: string): string {
	const slug = parseServiceKey(key)?.slug ?? '';
	return ADDED_SERVICE_KEY.test(slug) && findService(slug) ? serviceName(slug) : name;
}

/** Take a key apart again; null for anything that is not one. */
export function parseServiceKey(
	key: string
): { serviceId: string; kind: ServiceKind; slug: string } | null {
	const at = key.lastIndexOf(':');
	if (at <= 0) return null;
	const serviceId = key.slice(0, at);
	const tail = key.slice(at + 1);
	if (tail === 'cont' || tail === 'trad') return { serviceId, kind: tail, slug: '' };
	if (tail.startsWith('special-') && tail.length > 8)
		return { serviceId, kind: 'special', slug: tail.slice(8) };
	return null;
}

/** What the band needs, as stored (`type_jobs` and the dated values beside it). */
export interface BandNumbers {
	/** The usual band of each service type (`trad`, `cont`, an added service, `special`). */
	usual: (TemplateRow & { type: string })[];
	/** A number from a date on ("this and every later date"); `from` '' is before the first one. */
	changes: { type: string; positionId: string; from: string; needed: number }[];
	/** One date's own numbers; `type` is a service type, or one special's service key. */
	dated: { type: string; positionId: string; date: string; needed: number }[];
}

/** The band's numbers from the catalogue's rows (the writer and Rota setup's sheets hold a `Catalog`). */
export function bandNumbersOf(cat: Catalog): BandNumbers {
	return {
		usual: (cat.bandTypeJobs ?? []).map((x) => ({
			type: x.type,
			positionId: x.job,
			needed: x.need,
			optional: x.optional
		})),
		changes: (cat.changes ?? [])
			.filter((c) => c.field.startsWith('job:'))
			.map((c) => ({
				type: c.type,
				positionId: c.field.slice(4),
				from: c.from,
				needed: Number(c.value)
			})),
		dated: (cat.bandDated ?? []).map((d) => ({
			type: d.type,
			positionId: d.job,
			date: d.date,
			needed: d.need
		}))
	};
}

/** Whose numbers a band service follows: its service type, or `special` for a special service. */
export function bandTypeOf(key: string): string {
	const p = parseServiceKey(key);
	if (!p) return 'special';
	if (p.kind !== 'special') return p.kind;
	return ADDED_SERVICE_KEY.test(p.slug) ? p.slug : 'special';
}

/** The number a type usually had on a position on a date. */
export function usualBandNeed(n: BandNumbers, type: string, positionId: string, date: string) {
	let best: BandNumbers['changes'][number] | null = null;
	for (const c of n.changes) {
		if (c.type !== type || c.positionId !== positionId || c.from > date) continue;
		if (!best || c.from > best.from) best = c;
	}
	if (best) return best.needed;
	return n.usual.find((u) => u.type === type && u.positionId === positionId)?.needed ?? 0;
}

/** The band one service needs: its own numbers where it has them, else its type's on that date. */
export function bandTemplateFor(
	n: BandNumbers,
	key: string,
	date: string,
	positions: readonly BandPosition[]
): TemplateRow[] {
	const type = bandTypeOf(key);
	const own = (positionId: string, of: string) =>
		n.dated.find((d) => d.type === of && d.date === date && d.positionId === positionId)?.needed;
	return positions.flatMap((p) => {
		const needed = own(p.id, key) ?? own(p.id, type) ?? usualBandNeed(n, type, p.id, date);
		if (needed <= 0) return [];
		const usual = n.usual.find((u) => u.type === type && u.positionId === p.id);
		return [{ positionId: p.id, needed, optional: usual?.optional ?? false }];
	});
}

/** The seats a template makes, one per `needed`, in position order. Seats count from 1. */
export function seatsOf(
	template: readonly TemplateRow[],
	positions: readonly BandPosition[]
): { positionId: string; seat: number; optional: boolean }[] {
	const order = new Map(positions.map((p, i) => [p.id, p.sort * 1000 + i]));
	return [...template]
		.filter((t) => t.needed > 0 && order.has(t.positionId))
		.sort((a, b) => (order.get(a.positionId) ?? 0) - (order.get(b.positionId) ?? 0))
		.flatMap((t) =>
			Array.from({ length: t.needed }, (_, i) => ({
				positionId: t.positionId,
				seat: i + 1,
				optional: t.optional
			}))
		);
}

export interface FilledSeat {
	positionId: string;
	/** Who holds it ('' is open). */
	person: string;
}

export interface MinimumBand {
	ok: boolean;
	/** Neutral words for what is still to find; empty when ok. */
	missing: string[];
}

/**
 * The least a band can be: someone to lead (a worship leader or a lead vocal), a voice (any seat
 * of a voice position, the lead vocal included) and one rhythm instrument (keys, acoustic guitar, piano or organ). Counts held seats only. The words
 * say what is "Not yet" found, never a fault.
 */
export function minimumBand(
	seats: readonly FilledSeat[],
	positions: readonly BandPosition[] = DEFAULT_POSITIONS
): MinimumBand {
	const kindOf = new Map(positions.map((p) => [p.id, p.kind]));
	const held = seats.filter((s) => s.person.trim() !== '');
	const leads = held.filter(
		(s) => kindOf.get(s.positionId) === 'lead' || s.positionId === 'lead-vocal'
	);
	const voices = held.filter((s) => kindOf.get(s.positionId) === 'voice');
	const rhythm = held.filter((s) => RHYTHM_POSITION_IDS.includes(s.positionId));
	const missing: string[] = [];
	if (!leads.length) missing.push('Not yet: someone to lead (a worship leader or lead vocal)');
	if (!voices.length) missing.push('Not yet: a voice');
	if (!rhythm.length) missing.push('Not yet: a rhythm instrument (keys, acoustic guitar or organ)');
	return { ok: missing.length === 0, missing };
}

// ---------- warnings (the band desk) ----------
// Things worth a second look when a leader puts a name on a seat. Neutral words, never red, and a
// warning never blocks a save (the same rule as the AV Schedule's `state-check`).

/** A "most a month" answer as a number; 0 means no limit was given. */
export function bandMonthMax(answer: string): number {
	const n = Number.parseInt(answer, 10);
	return Number.isFinite(n) && n > 0 ? n : 0;
}

export type SlotWarningKind = 'away' | 'busy' | 'monthly' | 'position';

export interface SlotWarning {
	kind: SlotWarningKind;
	word: string;
}

/** What the check needs to know about one person for one seat. */
export interface SeatFacts {
	away: boolean;
	/** Holds another seat on this same service. */
	busy: boolean;
	/** Band services they already hold in this seat's month, this service left out. */
	monthCount: number;
	/** Their most a month (0 = none given). */
	max: number;
	/** Their level for the seat's position; null = not marked as playing it. */
	level: SkillLevel | null;
}

export function slotWarnings(f: SeatFacts): SlotWarning[] {
	const out: SlotWarning[] = [];
	if (f.away) out.push({ kind: 'away', word: 'Away that day' });
	if (f.busy) out.push({ kind: 'busy', word: 'Also in another position' });
	if (f.max > 0 && f.monthCount + 1 > f.max)
		out.push({ kind: 'monthly', word: `Past their ${f.max} a month` });
	if (f.level === null) out.push({ kind: 'position', word: 'Not marked as playing this' });
	else if (f.level === 'learning') out.push({ kind: 'position', word: 'Still learning this' });
	return out;
}

/** One service as the facts need it: its key, date and the held seats. */
export interface FactService {
	key: string;
	date: string;
	seats: { positionId: string; seat: number; person: string }[];
}

export interface FactPerson {
	rota: string;
	max: number;
	skills: Record<string, SkillLevel>;
}

/**
 * The facts for putting `person` in a seat of `service`. `services` is every service loaded (for
 * the month count), `away` the person's live away rows. Pure, so the page and the tests agree.
 */
export function factsFor(i: {
	person: FactPerson;
	service: FactService;
	positionId: string;
	seat: number;
	services: readonly FactService[];
	away: readonly Pick<AwayRow, 'kind' | 'from' | 'to' | 'week'>[];
}): SeatFacts {
	const { person, service } = i;
	const mine = (s: FactService) => s.seats.some((x) => x.person === person.rota);
	const month = service.date.slice(0, 7);
	return {
		away: i.away.some((r) => covers(r, service.date)),
		busy: service.seats.some(
			(x) => x.person === person.rota && !(x.positionId === i.positionId && x.seat === i.seat)
		),
		monthCount: i.services.filter(
			(s) => s.key !== service.key && s.date.slice(0, 7) === month && mine(s)
		).length,
		max: person.max,
		level: person.skills[i.positionId] ?? null
	};
}

export interface ServiceWarning {
	kind: 'no-leader' | 'short';
	word: string;
}

/**
 * The short form of `serviceWarnings` words for a one-line row: "leader, voice, rhythm". Reads the
 * words `serviceWarnings` writes (kept side by side so they change together); never invents a need.
 */
export function needsShort(words: readonly string[]): string[] {
	const out: string[] = [];
	const add = (w: string) => {
		if (!out.includes(w)) out.push(w);
	};
	for (const w of words) {
		if (w.startsWith('No worship leader') || w.includes('someone to lead')) add('leader');
		if (w.includes('a voice')) add('voice');
		if (w.includes('a rhythm instrument')) add('rhythm');
	}
	return out;
}

/** What a whole service is still short of: a worship leader, then the minimum band. */
export function serviceWarnings(
	seats: readonly FilledSeat[],
	positions: readonly BandPosition[] = DEFAULT_POSITIONS
): ServiceWarning[] {
	const kindOf = new Map(positions.map((p) => [p.id, p.kind]));
	const out: ServiceWarning[] = [];
	const leader = seats.some((s) => s.person.trim() !== '' && kindOf.get(s.positionId) === 'lead');
	if (!leader) out.push({ kind: 'no-leader', word: 'No worship leader yet' });
	const min = minimumBand(seats, positions);
	if (!min.ok)
		out.push({
			kind: 'short',
			word: `Short of the minimum band: ${min.missing.map((m) => m.replace(/^Not yet: /, '')).join(', ')}`
		});
	return out;
}

/** The next `count` Sundays on or after `today` (yyyy-MM-dd), for "Sundays I can't make". */
export function upcomingSundays(today: string, count: number): string[] {
	const d = new Date(`${today}T00:00:00Z`);
	d.setUTCDate(d.getUTCDate() + ((7 - d.getUTCDay()) % 7));
	return Array.from({ length: count }, (_, i) => {
		const x = new Date(d);
		x.setUTCDate(d.getUTCDate() + i * 7);
		return x.toISOString().slice(0, 10);
	});
}
