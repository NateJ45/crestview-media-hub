// The public "This Sunday" card, read from the D1 copy of the rota: the next Sunday row
// on or after today, with service times from Setup (before or after the swap date) and
// the earlier service first. Falls back to the hand-kept copy in hub.ts when the mirror
// is empty or Setup has no times, so the public pages always render.
import { thisSunday as fallback, type Service, type SundayCard } from '#lib/content/hub.js';
import { ROOMS, serviceTime, type ServiceName } from '#lib/team.js';
import { SLOT_INFO } from '#lib/admin-info.js';
import { getMeta, openSlots, servicesInRange } from './db';

export type PublicSunday = SundayCard;

const NAMES: ServiceName[] = ['Contemporary', 'Traditional'];

/** Sheet times are a 12-hour clock without am/pm; services run 7:00 to 6:59. */
function minutes(time: string): number {
	const [h, m] = time.split(':').map(Number);
	return ((h < 7 ? h + 12 : h) * 60 + (m || 0)) | 0;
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
			const key = SLOT_INFO[s.slot].tone;
			if (!dates.has(key)) dates.set(key, new Set());
			dates.get(key)!.add(s.date);
		}
		return order.map((key) => ({ key, job: names[key], sundays: dates.get(key)?.size ?? 0 }));
	} catch {
		return [];
	}
}

export function fallbackSunday(): PublicSunday {
	return { ...fallback, services: [...fallback.services] };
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
		for (const name of NAMES) {
			const time = serviceTime(meta.setup, name, next.date);
			if (time) services.push({ name, time, room: ROOMS[name], streamed: name === 'Traditional' });
		}
		if (services.length === 0) return fallbackSunday();
		services.sort((a, b) => minutes(a.time) - minutes(b.time));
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
