// Places and services in D1 (migration 0219): read them for the current request, and the writes,
// which only `callAction` reaches (sheet.ts). Every changed field gets a `catalogue_history` row;
// nothing is deleted. docs/REFERENCE.md "Places and services".
import {
	DEFAULT_CATALOG,
	setCatalog,
	type Catalog,
	type Place,
	type ServiceKey,
	type ServiceType
} from '#lib/catalog.js';
import type { Action, ActionResult } from '#lib/rota-types.js';

export const CATALOG_LIMITS = { place: 40, places: 40 } as const;

const SERVICE_NAME = /^[\p{L}\d '&.-]{1,30}$/u;

type Row = Record<string, unknown>;
const text = (v: unknown) => (v == null ? '' : String(v));

export async function readCatalog(db: D1Database): Promise<Catalog> {
	const [places, types] = await Promise.all([
		db.prepare(`SELECT * FROM places ORDER BY sort, name`).all<Row>(),
		db.prepare(`SELECT * FROM service_types ORDER BY sort, key`).all<Row>()
	]);
	return {
		places: places.results.map((r): Place => ({
			id: text(r.id),
			name: text(r.name),
			retired: r.retired_at != null,
			version: Number(r.version)
		})),
		types: types.results.map((r): ServiceType => ({
			key: text(r.key) as ServiceKey,
			name: text(r.name),
			placeId: text(r.place_id),
			streamed: Number(r.streamed) === 1,
			version: Number(r.version)
		}))
	};
}

/** Read it and make it the current one. A failed read keeps the code default, never an error. */
export async function loadCatalog(db: D1Database | undefined): Promise<Catalog> {
	let next = DEFAULT_CATALOG;
	try {
		if (db) next = await readCatalog(db);
	} catch (e) {
		console.error('[catalog] read failed', (e as Error).message);
	}
	setCatalog(next);
	return next;
}

type CatalogAction = Extract<
	Action,
	{ action: 'addPlace' | 'renamePlace' | 'movePlace' | 'retirePlace' | 'setServiceType' }
>;
const ACTIONS = new Set(['addPlace', 'renamePlace', 'movePlace', 'retirePlace', 'setServiceType']);
const isCatalogAction = (a: Action): a is CatalogAction => ACTIONS.has(a.action);

interface Ctx {
	db: D1Database;
	at: string;
	by: string;
}

const ok = (): ActionResult => ({ ok: true, version: 'hub' });
const invalid = (message: string): ActionResult => ({ ok: false, reason: 'invalid', message });
const gone = (message: string): ActionResult => ({ ok: false, reason: 'not_found', message });
const stale = (current: unknown): ActionResult => ({ ok: false, reason: 'stale', current });

function history(
	c: Ctx,
	area: 'places' | 'types',
	key: string,
	field: string,
	was: string | null,
	is: string
) {
	return c.db
		.prepare(
			`INSERT INTO catalogue_history (at, who, area, row_key, field, old_value, new_value)
			 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)`
		)
		.bind(c.at, c.by, area, key, field, was, is);
}

const clean = (v: unknown) => text(v).replace(/\s+/g, ' ').trim();

/** The message when `name` cannot be a place's name (`id`: the place keeping its own). */
function placeProblem(cat: Catalog, name: string, id?: string): string | null {
	if (!name || name.length > CATALOG_LIMITS.place || name.includes(','))
		return `A place name is 1 to ${CATALOG_LIMITS.place} characters, with no comma.`;
	const same = cat.places.find((p) => p.id !== id && p.name.toLowerCase() === name.toLowerCase());
	if (!same) return null;
	return same.retired
		? 'A place no longer used has that name. Bring it back instead.'
		: 'There is already a place with that name.';
}

async function addPlace(c: Ctx, cat: Catalog, raw: string): Promise<ActionResult> {
	const name = clean(raw);
	const bad = placeProblem(cat, name);
	if (bad) return invalid(bad);
	if (cat.places.length >= CATALOG_LIMITS.places) return invalid('That is a lot of places.');
	const id = crypto.randomUUID();
	await c.db.batch([
		c.db
			.prepare(
				`INSERT INTO places (id, name, sort, changed_at, changed_by)
				 VALUES (?1, ?2, (SELECT ifnull(max(sort), -1) + 1 FROM places), ?3, ?4)`
			)
			.bind(id, name, c.at, c.by),
		history(c, 'places', id, 'added', null, name)
	]);
	return ok();
}

/** The tables that keep a room as its words: a rename carries them along. */
const ROOM_TABLES = ['gear', 'library_items', 'gear_maps', 'gear_upkeep'];

async function renamePlace(
	c: Ctx,
	cat: Catalog,
	id: string,
	raw: string,
	expected: string | undefined
): Promise<ActionResult> {
	const p = cat.places.find((x) => x.id === id);
	if (!p) return gone('That place is not in the list.');
	const name = clean(raw);
	if (expected !== undefined && clean(expected) !== p.name) return stale(p.name);
	if (name === p.name) return ok();
	const bad = placeProblem(cat, name, id);
	if (bad) return invalid(bad);
	const res = await c.db
		.prepare(
			`UPDATE places SET name = ?1, version = version + 1, changed_at = ?2, changed_by = ?3
			 WHERE id = ?4 AND version = ?5`
		)
		.bind(name, c.at, c.by, id, p.version)
		.run();
	if (!res.meta.changes) return stale(p.name);
	await c.db.batch([
		history(c, 'places', id, 'name', p.name, name),
		...ROOM_TABLES.map((t) =>
			c.db.prepare(`UPDATE OR IGNORE ${t} SET room = ?1 WHERE room = ?2`).bind(name, p.name)
		)
	]);
	return ok();
}

/** One place up or down among those in use; the whole list is renumbered. */
async function movePlace(c: Ctx, cat: Catalog, id: string, dir: -1 | 1): Promise<ActionResult> {
	const inUse = cat.places.filter((p) => !p.retired);
	const i = inUse.findIndex((p) => p.id === id);
	const j = i + dir;
	if (i < 0) return gone('That place is not in the list.');
	if (j < 0 || j >= inUse.length) return ok();
	[inUse[i], inUse[j]] = [inUse[j], inUse[i]];
	const order = [...inUse, ...cat.places.filter((p) => p.retired)];
	await c.db.batch([
		...order.map((p, sort) =>
			c.db.prepare(`UPDATE places SET sort = ?1 WHERE id = ?2`).bind(sort, p.id)
		),
		history(c, 'places', id, 'moved', String(i + 1), String(j + 1))
	]);
	return ok();
}

async function retirePlace(
	c: Ctx,
	cat: Catalog,
	id: string,
	retired: boolean
): Promise<ActionResult> {
	const p = cat.places.find((x) => x.id === id);
	if (!p) return gone('That place is not in the list.');
	if (p.retired === retired) return ok();
	const used = cat.types.find((t) => t.placeId === id);
	if (retired && used)
		return invalid(`${used.name} meets there. Give that service another place first.`);
	await c.db.batch([
		c.db
			.prepare(
				`UPDATE places SET retired_at = ?1, version = version + 1, changed_at = ?2,
				   changed_by = ?3 WHERE id = ?4`
			)
			.bind(retired ? c.at : null, c.at, c.by, id),
		history(c, 'places', id, 'retired', p.retired ? 'yes' : 'no', retired ? 'yes' : 'no')
	]);
	return ok();
}

async function setServiceType(
	c: Ctx,
	cat: Catalog,
	a: Extract<Action, { action: 'setServiceType' }>
): Promise<ActionResult> {
	const t = cat.types.find((x) => x.key === a.key);
	if (!t) return gone('That service is not in the hub.');
	if (a.version !== t.version) return stale(t.name);
	const name = clean(a.name);
	if (!SERVICE_NAME.test(name))
		return invalid('A service name is 1 to 30 letters or numbers, no comma.');
	const lower = name.toLowerCase();
	const reserved = DEFAULT_CATALOG.types.filter((x) => x.key !== t.key);
	const others = [...cat.types.filter((x) => x.key !== t.key), ...reserved];
	if (lower.startsWith('both') || others.some((x) => x.name.toLowerCase() === lower))
		return invalid('The two services need different names.');
	const place = cat.places.find((p) => p.id === a.placeId);
	if (a.placeId && !place) return invalid('Pick a place from the list.');
	if (place?.retired && place.id !== t.placeId) return invalid('That place is no longer used.');
	const changes = (
		[
			['name', t.name, name],
			['place_id', t.placeId, a.placeId],
			['streamed', t.streamed ? '1' : '0', a.streamed ? '1' : '0']
		] as const
	).filter(([, was, is]) => was !== is);
	if (!changes.length) return ok();
	const res = await c.db
		.prepare(
			`UPDATE service_types SET name = ?1, place_id = ?2, streamed = ?3, version = version + 1,
			   changed_at = ?4, changed_by = ?5 WHERE key = ?6 AND version = ?7`
		)
		.bind(name, a.placeId, a.streamed ? 1 : 0, c.at, c.by, t.key, t.version)
		.run();
	if (!res.meta.changes) return stale(t.name);
	await c.db.batch(changes.map(([f, was, is]) => history(c, 'types', t.key, f, was, is)));
	return ok();
}

/** The places and services actions; null when it is some other action. */
export async function hubCatalogAction(
	db: D1Database,
	a: Action,
	now = new Date()
): Promise<ActionResult | null> {
	if (!isCatalogAction(a)) return null;
	const c: Ctx = { db, at: now.toISOString(), by: a.by };
	try {
		const cat = await readCatalog(db);
		let result: ActionResult;
		switch (a.action) {
			case 'addPlace':
				result = await addPlace(c, cat, a.name);
				break;
			case 'renamePlace':
				result = await renamePlace(c, cat, a.id, a.name, a.expected);
				break;
			case 'movePlace':
				result = await movePlace(c, cat, a.id, a.dir);
				break;
			case 'retirePlace':
				result = await retirePlace(c, cat, a.id, a.retired);
				break;
			case 'setServiceType':
				result = await setServiceType(c, cat, a);
				break;
		}
		// The rest of this request (the mirror rewrite, the page that answers) reads the new words.
		if (result.ok) await loadCatalog(db);
		return result;
	} catch (e) {
		console.error('[catalog] write failed', (e as Error).message);
		return { ok: false, reason: 'error', message: 'The hub could not save that.' };
	}
}
