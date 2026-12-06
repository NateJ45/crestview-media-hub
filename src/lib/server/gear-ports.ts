// Device ports (D1 `gear_ports`, migration 0177; docs/BOOTH-MAP-PLAN.md "Phase 3"). App-owned:
// nothing goes to the Sheet and nobody is emailed. Routes check `gear.read` / `gear.manage` first
// and pass the rota name as `by`. A save is one gear item's whole list at once, guarded by the
// `gear.ports_at` stamp the page loaded; a port left out is archived, never deleted. Audit rows
// hold ids and counts only. Many items' ports are read in one query.
import { GEAR_ID_RE } from '#lib/gear.js';
import { cleanPorts, type PortInput } from '#lib/gear-ports.js';
import type { GearPort, LineKind } from '#lib/gear-map.js';
import { audit } from './db.js';

interface PortRow {
	id: string;
	gear_id: string;
	name: string;
	dir: string;
	kind: string;
	sort: number;
	archived_at: string | null;
}

const toPort = (r: PortRow): GearPort => ({
	id: r.id,
	name: r.name,
	dir: r.dir as GearPort['dir'],
	kind: r.kind as LineKind
});

/** The live ports of several gear items, in order, by gear id. One query for up to 90 items. */
export async function portsForMany(
	db: D1Database,
	gearIds: string[]
): Promise<Record<string, GearPort[]>> {
	const ids = [...new Set(gearIds.filter((g) => GEAR_ID_RE.test(g)))];
	const out: Record<string, GearPort[]> = {};
	for (let i = 0; i < ids.length; i += 90) {
		const chunk = ids.slice(i, i + 90);
		const { results } = await db
			.prepare(
				`SELECT id, gear_id, name, dir, kind, sort, archived_at FROM gear_ports
				 WHERE archived_at IS NULL AND gear_id IN (${chunk.map(() => '?').join(',')})
				 ORDER BY gear_id, sort, id`
			)
			.bind(...chunk)
			.all<PortRow>();
		for (const r of results) (out[r.gear_id] ??= []).push(toPort(r));
	}
	return out;
}

export const portsFor = async (db: D1Database, gearId: string): Promise<GearPort[]> =>
	(await portsForMany(db, [gearId]))[gearId] ?? [];

/** The stamp each item's ports were last saved at ('' for never), for the guarded save. */
export async function portStamps(
	db: D1Database,
	gearIds: string[]
): Promise<Record<string, string>> {
	const ids = [...new Set(gearIds.filter((g) => GEAR_ID_RE.test(g)))].slice(0, 90);
	if (!ids.length) return {};
	const { results } = await db
		.prepare(`SELECT id, ports_at FROM gear WHERE id IN (${ids.map(() => '?').join(',')})`)
		.bind(...ids)
		.all<{ id: string; ports_at: string }>();
	return Object.fromEntries(results.map((r) => [r.id, r.ports_at]));
}

export type PortsWrite =
	| { ok: true; at: string; count: number }
	| { ok: false; problem: string }
	| { ok: false; missing: true }
	| { ok: false; stale: true };

const same = (a: GearPort[], b: PortInput[]) => JSON.stringify(a) === JSON.stringify(b);

/** Saves one item's whole list of ports. `expected` is the stamp the editor loaded. */
export async function savePorts(
	db: D1Database,
	by: string,
	gearId: string,
	raw: unknown,
	expected: string,
	now = new Date()
): Promise<PortsWrite> {
	if (!GEAR_ID_RE.test(gearId)) return { ok: false, missing: true };
	const r = cleanPorts(raw);
	if (!r.ok) return { ok: false, problem: r.problem };
	const list = r.value;
	const at = now.toISOString();

	const gear = await db
		.prepare(`SELECT ports_at FROM gear WHERE id = ? AND archived_at IS NULL`)
		.bind(gearId)
		.first<{ ports_at: string }>();
	if (!gear) return { ok: false, missing: true };
	const current = await portsFor(db, gearId);
	// Nothing changed: nothing to write, whatever the stamp.
	if (same(current, list)) return { ok: true, at: gear.ports_at, count: list.length };

	// A port id belongs to one gear item: never take over another's.
	if (list.length) {
		const { results } = await db
			.prepare(
				`SELECT id FROM gear_ports WHERE gear_id <> ? AND id IN (${list.map(() => '?').join(',')})`
			)
			.bind(gearId, ...list.map((p) => p.id))
			.all<{ id: string }>();
		if (results.length) return { ok: false, problem: 'Reload the page and try again.' };
	}

	const guard = await db
		.prepare(`UPDATE gear SET ports_at = ? WHERE id = ? AND archived_at IS NULL AND ports_at = ?`)
		.bind(at, gearId, expected)
		.run();
	if (!guard.meta?.changes) return { ok: false, stale: true };

	const known = new Set(
		(
			await db
				.prepare(`SELECT id FROM gear_ports WHERE gear_id = ?`)
				.bind(gearId)
				.all<{ id: string }>()
		).results.map((x) => x.id)
	);
	const keep = new Set(list.map((p) => p.id));
	const stmts: D1PreparedStatement[] = [];
	list.forEach((p, sort) => {
		stmts.push(
			known.has(p.id)
				? db
						.prepare(
							`UPDATE gear_ports SET name = ?, dir = ?, kind = ?, sort = ?, updated_by = ?, updated_at = ?, archived_at = NULL
							 WHERE id = ? AND gear_id = ?`
						)
						.bind(p.name, p.dir, p.kind, sort, by, at, p.id, gearId)
				: db
						.prepare(
							`INSERT INTO gear_ports (id, gear_id, name, dir, kind, sort, created_by, created_at, updated_by, updated_at)
							 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
						)
						.bind(p.id, gearId, p.name, p.dir, p.kind, sort, by, at, by, at)
		);
	});
	for (const c of current)
		if (!keep.has(c.id))
			stmts.push(
				db
					.prepare(
						`UPDATE gear_ports SET archived_at = ?, updated_by = ?, updated_at = ? WHERE id = ? AND gear_id = ?`
					)
					.bind(at, by, at, c.id, gearId)
			);
	if (stmts.length) await db.batch(stmts);
	await audit(db, by, 'gear.ports', { id: gearId, count: list.length });
	return { ok: true, at, count: list.length };
}
