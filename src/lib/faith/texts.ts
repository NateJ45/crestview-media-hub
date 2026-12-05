// The shapes of the public-domain texts kept in D1 `documents` (kind `faith`, one document per
// slug below, `meta` holds the text). They are imported once by `scripts/faith-import.mjs` from
// source files kept outside the repo (../crestview-church/Media/faith-sources/); the repo, its
// fixtures and its tests carry placeholder words only. Scripture is never stored here: it is the
// NIV from API.Bible (src/lib/server/bible-api.ts), fetched by the pull and cached for 30 days.

export const FAITH_KIND = 'faith';

/** Text sources and where each lives: a slug (or a slug prefix) in documents kind `faith`. */
export const FAITH_SLUGS = {
	/** `spurgeon-morning-01` .. `-12`: meta `{ days: { "05": { ref, text } } }` (day of month). */
	spurgeonMorning: (month: number) => `spurgeon-morning-${String(month).padStart(2, '0')}`,
	spurgeonEvening: (month: number) => `spurgeon-evening-${String(month).padStart(2, '0')}`,
	/** M'Cheyne's plan: meta `{ days: { "MM-DD": ["Genesis 1", "Ezra 1", "Matthew 1", "Acts 1"] } }`. */
	mcheyne: 'mcheyne',
	/** meta `{ items: [{ n, q, a, proofs: ["Romans 11:36"] }] }` (107). */
	catechism: 'westminster-shorter-catechism',
	/** meta `{ days: [{ day, title, qa: [{ n, q, a }] }] }` (52, Schaff). */
	heidelberg: 'heidelberg-catechism',
	/** meta `{ items: [{ id: "apostles" | "nicene", name, text }] }`. */
	creeds: 'creeds',
	/** meta `{ items: { "advent-1": { title, text } } }`, keyed by `sundayKey` (church-year.ts). */
	collects: 'bcp-collects',
	/** Matthew Henry, A Method for Prayer: meta `{ items: [{ title, text }] }`. */
	henry: 'matthew-henry-prayer',
	/** meta `{ offices: { morning|noonday|evening|compline: { name, parts: [{ heading, text }] } } }`. */
	office: 'bcp-office',
	/** meta `{ items: [{ title, text }] }`: Daily Devotions for Individuals and Families. */
	devotions: 'bcp-devotions',
	/** `bcp-psalter-1` .. : meta `{ psalms: { "23": { title?, text } } }`. */
	psalter: (chunk: number) => `bcp-psalter-${chunk}`,
	/** meta `{ days: { "MM-DD": { morning: { psalms: [23], lessons: ["Genesis 1"] }, evening: {...} } } }`. */
	lectionary: 'bcp-lectionary'
} as const;

/** The psalter is cut into chunks of 30 psalms so each document stays small. */
export const PSALTER_CHUNK = 30;
export const psalterChunkOf = (psalm: number) => Math.floor((psalm - 1) / PSALTER_CHUNK) + 1;

export type OfficeId = 'morning' | 'noonday' | 'evening' | 'compline';

export interface DevotionalDay {
	/** The text Spurgeon opened with, as he printed it (the reference only is shown with NIV words). */
	ref: string;
	text: string;
}

export interface Catechism {
	n: number;
	q: string;
	a: string;
	proofs: string[];
}

export interface HeidelbergDay {
	day: number;
	title: string;
	qa: { n: number; q: string; a: string }[];
}

export interface CreedItem {
	id: string;
	name: string;
	text: string;
}

export interface Collect {
	title: string;
	text: string;
}

export interface PrayerItem {
	title: string;
	text: string;
}

export interface OfficeText {
	name: string;
	parts: { heading: string; text: string }[];
}

export interface LectionaryDay {
	morning?: { psalms: number[]; lessons: string[] };
	evening?: { psalms: number[]; lessons: string[] };
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
	!!v && typeof v === 'object' && !Array.isArray(v);
const str = (v: unknown, max = 20_000) => (typeof v === 'string' ? v.slice(0, max) : '');
const strList = (v: unknown, max = 12) =>
	Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string').slice(0, max) : [];

/** Readers: stored meta is checked on the way out, so a bad row is a gap, never a broken page. */
export function readDevotionalDays(meta: unknown): Record<string, DevotionalDay> {
	const out: Record<string, DevotionalDay> = {};
	const days = isRecord(meta) && isRecord(meta.days) ? meta.days : {};
	for (const [k, v] of Object.entries(days)) {
		if (isRecord(v) && str(v.text)) out[k] = { ref: str(v.ref, 80), text: str(v.text) };
	}
	return out;
}

export function readCatechism(meta: unknown): Catechism[] {
	const items = isRecord(meta) && Array.isArray(meta.items) ? meta.items : [];
	return items.flatMap((v) =>
		isRecord(v) && str(v.q) && str(v.a)
			? [
					{
						n: Number(v.n) || 0,
						q: str(v.q, 600),
						a: str(v.a, 3000),
						proofs: strList(v.proofs, 12)
					}
				]
			: []
	);
}

export function readHeidelberg(meta: unknown): HeidelbergDay[] {
	const days = isRecord(meta) && Array.isArray(meta.days) ? meta.days : [];
	return days.flatMap((v) => {
		if (!isRecord(v) || !Array.isArray(v.qa)) return [];
		const qa = v.qa.flatMap((x) =>
			isRecord(x) && str(x.q) && str(x.a)
				? [{ n: Number(x.n) || 0, q: str(x.q, 800), a: str(x.a, 4000) }]
				: []
		);
		return qa.length ? [{ day: Number(v.day) || 0, title: str(v.title, 200), qa }] : [];
	});
}

export function readCreeds(meta: unknown): CreedItem[] {
	const items = isRecord(meta) && Array.isArray(meta.items) ? meta.items : [];
	return items.flatMap((v) =>
		isRecord(v) && str(v.text)
			? [{ id: str(v.id, 40), name: str(v.name, 120), text: str(v.text, 4000) }]
			: []
	);
}

export function readCollects(meta: unknown): Record<string, Collect> {
	const out: Record<string, Collect> = {};
	const items = isRecord(meta) && isRecord(meta.items) ? meta.items : {};
	for (const [k, v] of Object.entries(items))
		if (isRecord(v) && str(v.text)) out[k] = { title: str(v.title, 200), text: str(v.text, 3000) };
	return out;
}

export function readPrayers(meta: unknown): PrayerItem[] {
	const items = isRecord(meta) && Array.isArray(meta.items) ? meta.items : [];
	return items.flatMap((v) =>
		isRecord(v) && str(v.text) ? [{ title: str(v.title, 200), text: str(v.text, 4000) }] : []
	);
}

export function readOffices(meta: unknown): Partial<Record<OfficeId, OfficeText>> {
	const out: Partial<Record<OfficeId, OfficeText>> = {};
	const offices = isRecord(meta) && isRecord(meta.offices) ? meta.offices : {};
	for (const id of ['morning', 'noonday', 'evening', 'compline'] as const) {
		const o = offices[id];
		if (!isRecord(o) || !Array.isArray(o.parts)) continue;
		const parts = o.parts.flatMap((p) =>
			isRecord(p) && str(p.text) ? [{ heading: str(p.heading, 200), text: str(p.text, 8000) }] : []
		);
		if (parts.length) out[id] = { name: str(o.name, 120), parts };
	}
	return out;
}

export function readPsalms(meta: unknown): Record<string, { title: string; text: string }> {
	const out: Record<string, { title: string; text: string }> = {};
	const psalms = isRecord(meta) && isRecord(meta.psalms) ? meta.psalms : {};
	for (const [k, v] of Object.entries(psalms))
		if (isRecord(v) && str(v.text))
			out[k] = { title: str(v.title, 200), text: str(v.text, 20_000) };
	return out;
}

export function readLectionary(meta: unknown): Record<string, LectionaryDay> {
	const out: Record<string, LectionaryDay> = {};
	const days = isRecord(meta) && isRecord(meta.days) ? meta.days : {};
	const part = (v: unknown) =>
		isRecord(v)
			? {
					psalms: (Array.isArray(v.psalms) ? v.psalms : [])
						.map(Number)
						.filter((n) => n >= 1 && n <= 150)
						.slice(0, 6),
					lessons: strList(v.lessons, 4)
				}
			: undefined;
	for (const [k, v] of Object.entries(days))
		if (isRecord(v)) out[k] = { morning: part(v.morning), evening: part(v.evening) };
	return out;
}

export function readPlanDays(meta: unknown): Record<string, string[]> {
	const out: Record<string, string[]> = {};
	const days = isRecord(meta) && isRecord(meta.days) ? meta.days : {};
	for (const [k, v] of Object.entries(days)) out[k] = strList(v, 8);
	return out;
}
