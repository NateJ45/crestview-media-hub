// The public "This Sunday" card, read from the D1 copy of the rota: the next Sunday row
// on or after today, with service times from Setup (before or after the swap date) and
// the earlier service first. Falls back to the hand-kept copy in hub.ts when the mirror
// is empty or Setup has no times, so the public pages always render.
import { thisSunday as fallback, type Service, type SundayCard } from '#lib/content/hub.js';
import { jobName, roomOf, serviceName, serviceType } from '#lib/catalog.js';
import { serviceTime, timeWords, type ServiceName } from '#lib/team.js';
import { servicesOn, trainingJobOf } from '#lib/slots.js';
import { serviceMinutes } from '#lib/service-status.js';
import { addDays, getMeta, listPeople, listTraining, openSlots, servicesInRange } from './db';

export type PublicSunday = SundayCard;

/** As the card writes it: the Sheet's style, so an added service's "17:00" reads "5:00". An hour
 *  that would read as morning that way keeps its "pm". */
function cardTime(time: string): string {
	const [h, m] = time.split(':');
	const hour = Number(h);
	if (hour >= 19) return timeWords(time);
	return hour > 12 ? `${hour - 12}:${m}` : time;
}

function isSunday(iso: string): boolean {
	return new Date(`${iso}T12:00:00Z`).getUTCDay() === 0;
}

function monthDay(iso: string): string {
	return new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-US', {
		month: 'long',
		day: 'numeric',
		timeZone: 'UTC'
	});
}

export interface OpenRole {
	key: 'sound' | 'pp' | 'stream' | 'cam';
	job: string;
	/** Sundays in the window where this job still needs someone. */
	sundays: number;
}

export const OPEN_ROLE_WEEKS = 8;

/**
 * Where the team needs people, for the public home: for each job, how many of the next
 * eight Sundays still have it open. Counts only, never names. Empty if the mirror fails.
 */
export async function loadOpenRoles(db: D1Database, today: string): Promise<OpenRole[]> {
	const order: OpenRole['key'][] = ['sound', 'pp', 'stream', 'cam'];
	const names: Record<OpenRole['key'], string> = {
		sound: 'Sound',
		pp: 'ProPresenter',
		stream: 'Stream',
		cam: 'Camera'
	};
	try {
		const open = await openSlots(db, today, OPEN_ROLE_WEEKS);
		const dates = new Map<string, Set<string>>();
		for (const s of open) {
			// By job, so a job added in the hub is never counted as one of these four.
			const job = trainingJobOf(s.slot);
			const key = order.find((k) => job === (k === 'pp' ? 'pro' : k === 'cam' ? 'camera' : k));
			if (!key) continue;
			if (!dates.has(key)) dates.set(key, new Set());
			dates.get(key)!.add(s.date);
		}
		return order.map((key) => ({
			key,
			job: jobName(key) || names[key],
			sundays: dates.get(key)?.size ?? 0
		}));
	} catch {
		return [];
	}
}

export function fallbackSunday(): PublicSunday {
	// The built-in card, in today's words and rooms.
	return {
		...fallback,
		services: fallback.services.map((s) => {
			const key: ServiceName = s.key;
			return {
				...s,
				name: serviceName(key),
				room: roomOf(key),
				streamed: serviceType(key).streamed
			};
		})
	};
}

export async function loadPublicSunday(db: D1Database, today: string): Promise<PublicSunday> {
	try {
		const meta = await getMeta(db);
		const to = new Date(`${today}T12:00:00Z`);
		to.setUTCDate(to.getUTCDate() + 21);
		const rows = await servicesInRange(db, today, to.toISOString().slice(0, 10));
		const next = rows.find((r) => !r.special && isSunday(r.date));
		if (!meta?.setup || !next) return fallbackSunday();
		const services: Service[] = [];
		for (const name of servicesOn(next.slots, next.date)) {
			const time = serviceTime(meta.setup, name, next.date);
			if (time)
				services.push({
					key: name,
					name: serviceName(name),
					time: cardTime(time),
					room: roomOf(name),
					streamed: serviceType(name).streamed
				});
		}
		if (services.length === 0) return fallbackSunday();
		services.sort((a, b) => serviceMinutes(a.time) - serviceMinutes(b.time));
		return {
			title: 'This Sunday',
			date: monthDay(next.date),
			isoDate: next.date,
			services,
			sermonPassage: null
		};
	} catch {
		return fallbackSunday();
	}
}

// ---------- bench depth and Sundays to shadow (stream 4, 2026-12-02) ----------

export type BenchKey = OpenRole['key'];

export interface BenchRole {
	key: BenchKey;
	job: string;
	/** People on the rota whose Training tab says Trained for this job. Counts only. */
	trained: number;
	/** People on the rota learning it (Training, Learning). */
	learning: number;
}

/** Fewer trained people than this and the job reads "Help wanted" (the rule of three). */
export const BENCH_WANTED = 3;

const BENCH_COLUMNS: Record<BenchKey, 'sound' | 'pro' | 'stream' | 'camera'> = {
	sound: 'sound',
	pp: 'pro',
	stream: 'stream',
	cam: 'camera'
};
const BENCH_NAMES: Record<BenchKey, string> = {
	sound: 'Sound',
	pp: 'ProPresenter',
	stream: 'Stream',
	cam: 'Camera'
};

/**
 * How many people can do each job, counted as the team will stand at the end of the open-roles
 * window (so someone stepping back within eight weeks is already left out). Pure: the people
 * and Training rows in, counts out. Never a name.
 */
export function benchFrom(
	people: { rota: string; full: string; status: string; until: string | null }[],
	training: { name: string; sound: string; pro: string; stream: string; camera: string }[],
	from: string
): BenchRole[] {
	const norm = (s: string) => s.trim().toLowerCase();
	const keys = new Set(
		people
			.filter((p) => p.status === 'On rota' && !(p.until && p.until < from))
			.flatMap((p) => [norm(p.full), norm(p.rota)])
			.filter(Boolean)
	);
	const rows = training.filter((t) => keys.has(norm(t.name)));
	return (Object.keys(BENCH_COLUMNS) as BenchKey[]).map((key) => {
		const vals = rows.map((t) => norm(String(t[BENCH_COLUMNS[key]] ?? '')));
		return {
			key,
			job: BENCH_NAMES[key],
			trained: vals.filter((v) => v === 'trained').length,
			learning: vals.filter((v) => v.startsWith('training') || v.startsWith('learning')).length
		};
	});
}

/** Bench depth for the public pages. Empty if the mirror fails or has no Training rows. */
export async function loadBench(db: D1Database, today: string): Promise<BenchRole[]> {
	try {
		const [people, training] = await Promise.all([listPeople(db), listTraining(db)]);
		if (!training.length) return [];
		return benchFrom(people, training, addDays(today, OPEN_ROLE_WEEKS * 7));
	} catch {
		return [];
	}
}

export interface ShadowSunday {
	/** yyyy-mm-dd */
	isoDate: string;
	/** "December 13" */
	date: string;
	/** "Sun 13 Dec" pieces for the tile. */
	day: string;
	month: string;
	/** Earlier service first, from Setup. */
	services: { name: ServiceName; time: string }[];
}

/** A newcomer needs a few days' notice: the first Sunday offered is at least this far off. */
export const SHADOW_LEAD_DAYS = 5;
/** How far ahead the strip looks. */
export const SHADOW_WEEKS = 10;

/**
 * The next ordinary Sundays a newcomer could shadow, dates and service times only (no slot,
 * name or gap). Specials are left out. Empty if the mirror fails or Setup has no times.
 */
export async function loadShadowSundays(
	db: D1Database,
	today: string,
	count = 6
): Promise<ShadowSunday[]> {
	try {
		const meta = await getMeta(db);
		if (!meta?.setup) return [];
		const from = addDays(today, SHADOW_LEAD_DAYS);
		const rows = await servicesInRange(db, from, addDays(today, SHADOW_WEEKS * 7));
		const specials = new Set(rows.filter((r) => r.special).map((r) => r.date));
		const dates = [
			...new Set(rows.filter((r) => !r.special && isSunday(r.date)).map((r) => r.date))
		]
			.filter((d) => !specials.has(d))
			.sort()
			.slice(0, Math.max(1, Math.min(8, count)));
		const out: ShadowSunday[] = [];
		for (const iso of dates) {
			const services: ShadowSunday['services'] = [];
			// One ordinary Sunday row per date (specials were left out above).
			const row = rows.find((r) => !r.special && r.date === iso)!;
			for (const name of servicesOn(row.slots, iso)) {
				const time = serviceTime(meta.setup, name, iso);
				if (time) services.push({ name, time: cardTime(time) });
			}
			if (!services.length) continue;
			services.sort((a, b) => serviceMinutes(a.time) - serviceMinutes(b.time));
			const d = new Date(`${iso}T12:00:00Z`);
			out.push({
				isoDate: iso,
				date: monthDay(iso),
				day: String(d.getUTCDate()),
				month: d.toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' }),
				services
			});
		}
		return out;
	} catch {
		return [];
	}
}
