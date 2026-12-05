// Subsplash sermons and live times for /watch (docs/REFERENCE.md "Subsplash feed"). Only the 5-minute pull
// (and a verified webhook) fetch, through `refreshSubsplash`; a public request only reads, through
// `loadSubsplash`. Off unless the Worker secrets AND the Hub setting are on (subsplashOn).
// Nothing here throws: any failure keeps the last good rows (or none) and records a one-word
// problem for Hub settings.
import {
	cleanLiveTimes,
	cleanSermons,
	SERMONS_MAX,
	subsplashKeysSet,
	subsplashOn,
	type LiveTime,
	type Sermon,
	type SubsplashEnv,
	type SubsplashLive
} from '#lib/subsplash.js';
import { getHubSettings } from './hub-settings.js';
import { readFromSubsplash, type SubsplashProblem, type SubsplashReader } from './subsplash-api.js';

/** The pull asks every 5 minutes; Subsplash is read at most this often (a webhook skips it). */
export const REFRESH_EVERY_MS = 15 * 60 * 1000;

interface StateRow {
	tried_at: string | null;
	ok_at: string | null;
	problem: string | null;
}

async function readState(db: D1Database): Promise<StateRow | null> {
	return db
		.prepare(`SELECT tried_at, ok_at, problem FROM subsplash_state WHERE id = 1`)
		.first<StateRow>();
}

async function writeState(db: D1Database, set: Partial<StateRow>): Promise<void> {
	const keys = Object.keys(set) as (keyof StateRow)[];
	await db
		.prepare(
			`INSERT INTO subsplash_state (id, ${keys.join(', ')}) VALUES (1, ${keys.map(() => '?').join(', ')})
			 ON CONFLICT(id) DO UPDATE SET ${keys.map((k) => `${k} = excluded.${k}`).join(', ')}`
		)
		.bind(...keys.map((k) => set[k] ?? null))
		.run();
}

export type RefreshResult =
	| { ran: false; why: 'off' | 'recent' }
	| { ran: true; ok: true; sermons: number; live: number }
	| { ran: true; ok: false; problem: SubsplashProblem };

/**
 * Read Subsplash and replace the stored rows. From the pull (`force` false: at most every 15
 * minutes) and a verified webhook (`force` true). Never throws.
 */
export async function refreshSubsplash(
	db: D1Database,
	env: SubsplashEnv,
	opts: { now?: Date; force?: boolean; read?: SubsplashReader; fetcher?: typeof fetch } = {}
): Promise<RefreshResult> {
	const now = opts.now ?? new Date();
	try {
		if (!subsplashOn(env, await getHubSettings(db))) return { ran: false, why: 'off' };
		const state = await readState(db);
		const last = state?.tried_at ? Date.parse(state.tried_at) : NaN;
		if (!opts.force && Number.isFinite(last) && now.getTime() - last < REFRESH_EVERY_MS)
			return { ran: false, why: 'recent' };
		await writeState(db, { tried_at: now.toISOString() });

		let read;
		try {
			read = await (opts.read ?? readFromSubsplash)(env, opts.fetcher ?? fetch);
		} catch {
			read = { ok: false as const, problem: 'error' as const };
		}
		if (!read.ok) {
			await writeState(db, { problem: read.problem });
			return { ran: true, ok: false, problem: read.problem };
		}
		const sermons = cleanSermons(read.sermons);
		const live = cleanLiveTimes(read.live, now);
		// Something came back but none of it passed the checks: keep the last good rows.
		if (!sermons.length && !live.length && (read.sermons.length || read.live.length)) {
			await writeState(db, { problem: 'unreadable' });
			return { ran: true, ok: false, problem: 'unreadable' };
		}
		const at = now.toISOString();
		const insert = db.prepare(
			`INSERT INTO subsplash_items (kind, id, position, title, day, starts_at, thumb, href, fetched_at)
			 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
		);
		await db.batch([
			db.prepare(`DELETE FROM subsplash_items`),
			...sermons.map((s, i) =>
				insert.bind('sermon', s.id, i, s.title, s.date, null, s.thumb, s.href, at)
			),
			...live.map((l, i) =>
				insert.bind('live', l.id, i, l.title, null, l.startsAt, null, null, at)
			),
			db
				.prepare(
					`INSERT INTO subsplash_state (id, tried_at, ok_at, problem) VALUES (1, ?, ?, NULL)
				 ON CONFLICT(id) DO UPDATE SET ok_at = excluded.ok_at, problem = NULL`
				)
				.bind(at, at)
		]);
		return { ran: true, ok: true, sermons: sermons.length, live: live.length };
	} catch {
		return { ran: true, ok: false, problem: 'error' };
	}
}

interface ItemRow {
	kind: 'sermon' | 'live';
	id: string;
	title: string;
	day: string | null;
	starts_at: string | null;
	thumb: string | null;
	href: string | null;
}

/**
 * What /watch's `sermons` block draws. Undefined while off or with nothing stored, so the block
 * draws nothing. A read only, for a public request. Never throws.
 */
export async function loadSubsplash(
	db: D1Database,
	env: SubsplashEnv,
	now = new Date(),
	count = SERMONS_MAX
): Promise<SubsplashLive | undefined> {
	try {
		if (!subsplashKeysSet(env)) return undefined;
		if (!subsplashOn(env, await getHubSettings(db))) return undefined;
		const { results } = await db
			.prepare(
				`SELECT kind, id, title, day, starts_at, thumb, href FROM subsplash_items
				 ORDER BY kind, position`
			)
			.all<ItemRow>();
		// The stored rows were checked on the way in; check again so a bad row is never drawn.
		const sermons: Sermon[] = cleanSermons(
			results
				.filter((r) => r.kind === 'sermon')
				.map((r) => ({ id: r.id, title: r.title, date: r.day, thumb: r.thumb, href: r.href }))
		).slice(0, Math.max(1, Math.min(count, SERMONS_MAX)));
		const next: LiveTime | null =
			cleanLiveTimes(
				results
					.filter((r) => r.kind === 'live')
					.map((r) => ({ id: r.id, title: r.title, startsAt: r.starts_at })),
				now
			)[0] ?? null;
		if (!sermons.length && !next) return undefined;
		return { sermons, next };
	} catch {
		return undefined;
	}
}

/** For Hub settings: are the keys set, and how did the last read go? Never throws. */
export async function subsplashStatus(
	db: D1Database,
	env: SubsplashEnv
): Promise<{ keys: boolean; okAt: string | null; triedAt: string | null; problem: string | null }> {
	const keys = subsplashKeysSet(env);
	try {
		const s = await readState(db);
		return {
			keys,
			okAt: s?.ok_at ?? null,
			triedAt: s?.tried_at ?? null,
			problem: s?.problem ?? null
		};
	} catch {
		return { keys, okAt: null, triedAt: null, problem: null };
	}
}
