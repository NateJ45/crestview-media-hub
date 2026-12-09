// The worship band rota, pure part (no D1, no clock). Positions, the usual band for a kind of
// service, skill levels, the minimum-band check and the service key. The tables and every write
// are server/band-rota.ts. Words are neutral: a gap is "Not yet", never red.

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
	cont: 'Contemporary',
	trad: 'Traditional',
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
export const DEFAULT_TEMPLATES: Record<ServiceKind, readonly TemplateRow[]> = {
	cont: [
		{ positionId: 'leader', needed: 1, optional: false },
		{ positionId: 'lead-vocal', needed: 1, optional: false },
		{ positionId: 'vocals', needed: 2, optional: false },
		{ positionId: 'keys', needed: 1, optional: false },
		{ positionId: 'acoustic', needed: 1, optional: false },
		{ positionId: 'electric', needed: 1, optional: true },
		{ positionId: 'bass', needed: 1, optional: false },
		{ positionId: 'drums', needed: 1, optional: false }
	],
	trad: [],
	special: []
};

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
