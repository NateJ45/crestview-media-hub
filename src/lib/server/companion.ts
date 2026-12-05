// The desktop companion feed (`GET /api/companion`, docs/REFERENCE.md "Desktop companion"): four numbers
// for one configured member's desktop console. Counts and a time only, never a name, email or
// any other person's detail. Read only: nothing here writes to D1 (the swap sweep that expires
// old swaps is left to the pages; expired rows are filtered by their `expires_at` instead).
import { addDays, getMeta, sundaysFor, todayIso } from './db.js';
import { loadPublicSunday } from './public-sunday.js';
import { bearerMatches } from './sync.js';
import { serviceTime } from '#lib/team.js';
import {
	LIVE_MINUTES,
	churchTimeToUtc,
	serviceMinutes,
	serviceStatus
} from '#lib/service-status.js';
import type { SlotKey } from '#lib/rota-types.js';

export interface CompanionFeed {
	/** Unix seconds: start of the member's next Sunday job within 7 days (or one under way), else null. */
	nextShift: number | null;
	/** True while a service is in its live window, the same clock as /watch's liveStage block. */
	onAir: boolean;
	/** Open swaps asked of the member, plus agreed swaps waiting for a leader's approval. */
	swapsWaiting: number;
	/** "Try a Sunday" enquiries still on the `new` stage. */
	enquiriesNew: number;
	/** Unix seconds when this answer was made. */
	generatedAt: number;
}

const WINDOW_DAYS = 7;

/** Which service a slot belongs to; Photo and Video cover the whole Sunday (earliest service). */
function serviceForSlot(slot: SlotKey): 'Traditional' | 'Contemporary' | null {
	if (slot.startsWith('trad')) return 'Traditional';
	if (slot.startsWith('cont')) return 'Contemporary';
	return null;
}

/** 12-hour Sheet time ("9:30", "1:00") to a 24-hour "HH:MM" on the church's clock. */
function to24(time: string): string {
	const m = serviceMinutes(time);
	return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

/** Start of the member's next Sunday job (Unix seconds) that has not ended and starts within 7 days. */
export async function nextShiftFor(
	db: D1Database,
	member: string,
	now: Date
): Promise<number | null> {
	if (!member) return null;
	const today = todayIso(now);
	const [mine, meta] = await Promise.all([sundaysFor(db, member, today, 4), getMeta(db)]);
	const setup = meta?.setup ?? null;
	const until = now.getTime() + WINDOW_DAYS * 86_400_000;
	const starts: number[] = [];
	for (const row of mine) {
		if (row.service.special || row.service.date > addDays(today, WINDOW_DAYS)) continue;
		for (const slot of row.jobs) {
			const named = serviceForSlot(slot);
			const times = (named ? [named] : (['Traditional', 'Contemporary'] as const))
				.map((n) => serviceTime(setup, n, row.service.date))
				.filter((t): t is string => !!t)
				.sort((a, b) => serviceMinutes(a) - serviceMinutes(b));
			if (!times[0]) continue;
			const at = churchTimeToUtc(row.service.date, to24(times[0]));
			if (!at) continue;
			const start = at.getTime();
			if (start + LIVE_MINUTES * 60_000 > now.getTime() && start <= until) starts.push(start);
		}
	}
	return starts.length ? Math.floor(Math.min(...starts) / 1000) : null;
}

/** Open swaps asked of the member (not passed, not expired) plus agreed ones awaiting a leader. */
export async function swapsWaitingFor(db: D1Database, member: string, now: Date): Promise<number> {
	const row = await db
		.prepare(
			`SELECT COUNT(*) AS n FROM swaps WHERE expires_at > ?2 AND (
				(status = 'open' AND ?1 <> '' AND asked = ?1 AND person <> ?1
					AND id NOT IN (SELECT swap_id FROM swap_passes WHERE person = ?1))
				OR status = 'agreed')`
		)
		.bind(member, now.toISOString())
		.first<{ n: number }>();
	return row?.n ?? 0;
}

export async function enquiriesNewCount(db: D1Database): Promise<number> {
	const row = await db
		.prepare(`SELECT COUNT(*) AS n FROM enquiries WHERE stage = 'new'`)
		.first<{ n: number }>();
	return row?.n ?? 0;
}

export async function companionFeed(
	db: D1Database,
	member: string,
	now = new Date()
): Promise<CompanionFeed> {
	const [nextShift, sunday, swapsWaiting, enquiriesNew] = await Promise.all([
		nextShiftFor(db, member, now),
		loadPublicSunday(db, todayIso(now)),
		swapsWaitingFor(db, member, now),
		enquiriesNewCount(db)
	]);
	return {
		nextShift,
		onAir: serviceStatus(now, sunday).state === 'live',
		swapsWaiting,
		enquiriesNew,
		generatedAt: Math.floor(now.getTime() / 1000)
	};
}

const HEADERS = { 'cache-control': 'no-store', 'x-robots-tag': 'noindex' };

/** The whole route, testable without the Worker: 401 unless the bearer token matches. */
export async function companionResponse(
	request: Request,
	env: { DB: D1Database; COMPANION_TOKEN?: string; COMPANION_MEMBER?: string },
	now = new Date()
): Promise<Response> {
	if (!(await bearerMatches(request.headers.get('authorization'), env.COMPANION_TOKEN))) {
		return new Response('Unauthorized', {
			status: 401,
			headers: { ...HEADERS, 'www-authenticate': 'Bearer' }
		});
	}
	try {
		const feed = await companionFeed(env.DB, (env.COMPANION_MEMBER ?? '').trim(), now);
		return Response.json(feed, { headers: HEADERS });
	} catch {
		return Response.json({ error: 'unavailable' }, { status: 503, headers: HEADERS });
	}
}
