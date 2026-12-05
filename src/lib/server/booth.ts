// Booth links, the D1 side (docs/REFERENCE.md "Booth bridge"). `integrations` holds one row per booth
// product (on or off, read-only, last heard from, the latest status) and `booth_events` the
// stream's timeline. Only `recordBooth` (POST /api/booth, from the realtime sidecar with the
// shared secret) writes status and events, and only for a link an admin has switched on; only
// `setIntegration` (/admin/setup/integrations, integrations.manage) switches one. Nothing here
// touches the rota, the Sheet or the live run, and nothing is emailed or pushed.
import {
	BOOTH_PRODUCTS,
	isBoothProduct,
	parseBoothMessage,
	productOf,
	type BoothMessage,
	type BoothProduct,
	type BoothStatus,
	type ObsEventKind
} from '#lib/booth-protocol.js';
import { boothLamps, isFresh, OFFER_FRESH_MS, type BoothRow } from '#lib/booth.js';
import type { SystemLamp } from '#lib/console-systems.js';
import { audit, todayIso } from './db.js';

interface Row {
	product: string;
	enabled: number;
	mode: string;
	heard_at: string | null;
	state: string | null;
	state_at: string | null;
	updated_by: string | null;
	updated_at: string | null;
}

export interface Integration extends BoothRow {
	mode: 'read';
	updatedBy: string | null;
	updatedAt: string | null;
}

/** The stored status, checked again on the way out: a row that no longer parses reads as none. */
function stateOf(json: string | null): BoothStatus | null {
	if (!json) return null;
	try {
		const m = parseBoothMessage(JSON.parse(json));
		return m && m.type !== 'obs.event' && m.type !== 'pp.playlist' ? m : null;
	} catch {
		return null;
	}
}

/** Every booth link, in product order (a missing row reads as off). Never throws. */
export async function listIntegrations(db: D1Database): Promise<Integration[]> {
	const { results } = await db
		.prepare('SELECT * FROM integrations')
		.all<Row>()
		.catch(() => ({ results: [] as Row[] }));
	return BOOTH_PRODUCTS.map((product) => {
		const r = results.find((x) => x.product === product);
		return {
			product,
			enabled: r?.enabled === 1,
			mode: 'read',
			heardAt: r?.heard_at ?? null,
			state: r?.enabled === 1 ? stateOf(r.state) : null,
			stateAt: r?.state_at ?? null,
			updatedBy: r?.updated_by ?? null,
			updatedAt: r?.updated_at ?? null
		};
	});
}

/**
 * Switch one link on or off (audited). Switching off clears its stored status, so nothing it
 * said lingers; its timeline rows stay for the recap.
 */
export async function setIntegration(
	db: D1Database,
	product: BoothProduct,
	on: boolean,
	by: string,
	now = new Date()
): Promise<void> {
	if (!isBoothProduct(product)) throw new Error('not a booth product');
	await db
		.prepare(
			`INSERT INTO integrations (product, enabled, updated_by, updated_at) VALUES (?1, ?2, ?3, ?4)
			 ON CONFLICT (product) DO UPDATE SET enabled = ?2, updated_by = ?3, updated_at = ?4,
			   state = CASE WHEN ?2 = 1 THEN state ELSE NULL END,
			   state_at = CASE WHEN ?2 = 1 THEN state_at ELSE NULL END`
		)
		.bind(product, on ? 1 : 0, by, now.toISOString())
		.run();
	await audit(db, by, 'integration.switch', { product, on });
}

/** "Heard from" is written at most this often per link when nothing else changed. */
const HEARD_EVERY_MS = 30_000;

/**
 * Store what the bridge sent (already checked by the sidecar; checked again here). For each
 * link: when it was heard from (even while off), and while on, its latest status and OBS's
 * timeline events. Writes nothing for a status that has not changed, beyond the heard time.
 * Returns how many rows it wrote.
 */
export async function recordBooth(
	db: D1Database,
	raw: unknown[],
	now = new Date()
): Promise<number> {
	const msgs = raw
		.slice(0, 20)
		.map(parseBoothMessage)
		.filter((m): m is BoothMessage => !!m);
	if (!msgs.length) return 0;
	const rows = await listIntegrations(db);
	const at = now.toISOString();
	const day = todayIso(now);
	const writes: D1PreparedStatement[] = [];
	const heard = new Set<BoothProduct>();
	const latest = new Map<BoothProduct, BoothStatus>();
	for (const m of msgs) {
		const product = productOf(m);
		const row = rows.find((r) => r.product === product)!;
		heard.add(product);
		if (!row.enabled) continue;
		if (m.type === 'pp.playlist') {
			// The loaded playlist (names only) has its own row, for the playlist checks; the link's
			// status row stays pp.status's. `at` moves only when the playlist changed.
			writes.push(
				m.connected && m.name
					? db
							.prepare(
								`INSERT INTO booth_playlist (id, name, items, at) VALUES (1, ?1, ?2, ?3)
								 ON CONFLICT (id) DO UPDATE SET at = CASE WHEN name = ?1 AND items = ?2 THEN at ELSE ?3 END,
								   name = ?1, items = ?2`
							)
							.bind(m.name, JSON.stringify(m.items), at)
					: db.prepare('DELETE FROM booth_playlist WHERE id = 1')
			);
		} else if (m.type === 'obs.event')
			writes.push(
				db
					.prepare('INSERT INTO booth_events (at, day, kind, n) VALUES (?1, ?2, ?3, ?4)')
					.bind(at, day, m.event, m.n)
			);
		else latest.set(product, m);
	}
	for (const product of heard) {
		const row = rows.find((r) => r.product === product)!;
		const status = latest.get(product);
		const changed = !!status && JSON.stringify(status) !== JSON.stringify(row.state);
		if (changed)
			writes.push(
				db
					.prepare(
						'UPDATE integrations SET state = ?2, state_at = ?3, heard_at = ?3 WHERE product = ?1 AND enabled = 1'
					)
					.bind(product, JSON.stringify(status), at)
			);
		else if (!isFresh(row.heardAt, now, HEARD_EVERY_MS))
			writes.push(
				db.prepare('UPDATE integrations SET heard_at = ?2 WHERE product = ?1').bind(product, at)
			);
	}
	if (writes.length) await db.batch(writes);
	return writes.length;
}

export interface BoothNow {
	/** The lamps, or null when no link is on (the strip is not drawn at all). */
	lamps: SystemLamp[] | null;
	/** ProPresenter's presentation title, while its link is on and fresh: for the live offer only. */
	presentation: string | null;
}

/** What the booth looks like now, for the lamps and the live offer. One read; never throws. */
export async function boothNow(db: D1Database, now = new Date()): Promise<BoothNow> {
	const rows = await listIntegrations(db);
	const pp = rows.find((r) => r.product === 'propresenter');
	const presentation =
		pp?.state?.type === 'pp.status' &&
		pp.state.connected &&
		isFresh(pp.heardAt, now) &&
		isFresh(pp.stateAt, now, OFFER_FRESH_MS)
			? pp.state.presentation || null
			: null;
	return { lamps: boothLamps(rows, now), presentation };
}

/** One day's stream timeline, oldest first, for the recap's counts. Never throws. */
export async function streamEvents(
	db: D1Database,
	day: string
): Promise<{ at: string; kind: ObsEventKind; n: number }[]> {
	const { results } = await db
		.prepare('SELECT at, kind, n FROM booth_events WHERE day = ?1 ORDER BY at, id')
		.bind(day)
		.all<{ at: string; kind: ObsEventKind; n: number }>()
		.catch(() => ({ results: [] }));
	return results;
}

/** The playlist ProPresenter has loaded (names only), or null when none is loaded or the link is off. */
export async function loadedPlaylist(
	db: D1Database
): Promise<{ name: string; items: string[]; at: string } | null> {
	const pp = (await listIntegrations(db)).find((r) => r.product === 'propresenter');
	if (!pp?.enabled) return null;
	const r = await db
		.prepare('SELECT name, items, at FROM booth_playlist WHERE id = 1')
		.first<{ name: string; items: string; at: string }>()
		.catch(() => null);
	if (!r) return null;
	try {
		const items = JSON.parse(r.items);
		return Array.isArray(items) && items.every((i) => typeof i === 'string')
			? { name: r.name, items, at: r.at }
			: null;
	} catch {
		return null;
	}
}
