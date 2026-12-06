// The equipment list (D1 `gear`, migration 0040). App-owned: nothing goes to the Sheet and
// nobody is emailed. Routes check `gear.read` / `gear.manage` first and pass the rota name as
// `by`. Archive, never delete; every change is audited. `notes` are for coordinators: only
// the `...Private` reads return them.
import {
	cleanGearInput,
	cleanGearLinks,
	GEAR_ID_RE,
	newGearId,
	type GearInput,
	type GearLink,
	type GearItem,
	type GearItemPrivate,
	type GearKind,
	type GearJob,
	type GearProblems,
	type GearState
} from '#lib/gear.js';
import { audit } from './db.js';
import { getMediaMany, mediaImage } from './media.js';

interface GearRow {
	id: string;
	name: string;
	kind: string;
	job: string;
	room: string;
	purpose: string;
	guides: string;
	photo: string;
	links: string;
	model: string;
	panel: string;
	installed_year: number | null;
	state: string;
	notes: string;
	updated_at: string;
	updated_by: string;
	archived_at: string | null;
}

function parseGuides(s: string): string[] {
	try {
		const v = JSON.parse(s);
		return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
	} catch {
		return [];
	}
}

/** The stored links, cleaned again on the way out so a bad row never reaches a page. */
function parseLinks(s: string): GearLink[] {
	try {
		const c = cleanGearLinks(JSON.parse(s));
		return c.ok ? c.value : [];
	} catch {
		return [];
	}
}

const toItem = (r: GearRow): GearItem => ({
	id: r.id,
	name: r.name,
	kind: r.kind as GearKind,
	job: r.job as GearJob | '',
	room: r.room,
	purpose: r.purpose,
	guides: parseGuides(r.guides),
	photo: r.photo,
	model: r.model,
	links: parseLinks(r.links),
	panel: r.panel,
	installedYear: r.installed_year,
	state: r.state as GearState,
	updatedAt: r.updated_at,
	updatedBy: r.updated_by,
	archivedAt: r.archived_at
});

const COLS =
	'id, name, kind, job, room, purpose, guides, photo, links, model, panel, installed_year, state, updated_at, updated_by, archived_at';

/** True when `media:<id>` names a live picture (not a video) in the media library. */
async function photoExists(db: D1Database, photo: string): Promise<boolean> {
	if (!photo) return true;
	const r = await db
		.prepare(`SELECT 1 AS ok FROM media WHERE id = ? AND status = 'active' AND mime <> 'video/mp4'`)
		.bind(photo.slice('media:'.length))
		.first();
	return !!r;
}

/** True when this library picture is some live gear item's photo (the media route serves it to
 *  `gear.read` people: it needs no release because it is signed-in only). */
export async function isGearPhoto(db: D1Database, mediaId: string): Promise<boolean> {
	const r = await db
		.prepare(`SELECT 1 AS ok FROM gear WHERE photo = ? AND archived_at IS NULL LIMIT 1`)
		.bind(`media:${mediaId}`)
		.first();
	return !!r;
}

async function rows(db: D1Database, cols: string, archived: boolean): Promise<GearRow[]> {
	const { results } = await db
		.prepare(
			`SELECT ${cols} FROM gear WHERE archived_at IS ${archived ? 'NOT NULL' : 'NULL'}
			 ORDER BY room = '', room, name COLLATE NOCASE, id`
		)
		.all<GearRow>();
	return results;
}

/** What volunteers see: live items, without the private notes. */
export async function listGear(db: D1Database): Promise<GearItem[]> {
	return (await rows(db, COLS, false)).map(toItem);
}

/** The coordinators' list, with notes; `archived` for the archive view. */
export async function listGearPrivate(
	db: D1Database,
	opts: { archived?: boolean } = {}
): Promise<GearItemPrivate[]> {
	return (await rows(db, `${COLS}, notes`, !!opts.archived)).map((r) => ({
		...toItem(r),
		notes: r.notes
	}));
}

/** One live item, without the private notes. */
export async function getGear(db: D1Database, id: string): Promise<GearItem | null> {
	if (!GEAR_ID_RE.test(id)) return null;
	const r = await db
		.prepare(`SELECT ${COLS} FROM gear WHERE id = ? AND archived_at IS NULL`)
		.bind(id)
		.first<GearRow>();
	return r ? toItem(r) : null;
}

export type GearWrite =
	{ ok: true; id: string } | { ok: false; problems: GearProblems } | { ok: false; missing: true };

export async function createGear(
	db: D1Database,
	by: string,
	input: GearInput,
	now = new Date()
): Promise<GearWrite> {
	const r = cleanGearInput(input);
	if (!r.ok) return { ok: false, problems: r.problems };
	const v = r.value;
	if (!(await photoExists(db, v.photo)))
		return { ok: false, problems: { photo: 'That picture is not in the library.' } };
	const at = now.toISOString();
	// Six characters from 32 is a billion ids; try again on the off chance one is taken.
	let id = newGearId();
	while (await db.prepare(`SELECT id FROM gear WHERE id = ?`).bind(id).first()) id = newGearId();
	await db
		.prepare(
			`INSERT INTO gear (id, name, kind, job, room, purpose, guides, photo, links, model, panel, installed_year, state, notes,
			 created_by, created_at, updated_by, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
		)
		.bind(
			id,
			v.name,
			v.kind,
			v.job,
			v.room,
			v.purpose,
			JSON.stringify(v.guides),
			v.photo,
			JSON.stringify(v.links),
			v.model,
			v.panel,
			v.installedYear,
			v.state,
			v.notes,
			by,
			at,
			by,
			at
		)
		.run();
	await audit(db, by, 'gear.add', { id, name: v.name });
	return { ok: true, id };
}

export async function updateGear(
	db: D1Database,
	by: string,
	id: string,
	input: GearInput,
	now = new Date()
): Promise<GearWrite> {
	const r = cleanGearInput(input);
	if (!r.ok) return { ok: false, problems: r.problems };
	const v = r.value;
	if (!(await photoExists(db, v.photo)))
		return { ok: false, problems: { photo: 'That picture is not in the library.' } };
	const done = await db
		.prepare(
			`UPDATE gear SET name = ?, kind = ?, job = ?, room = ?, purpose = ?, guides = ?, photo = ?, links = ?, model = ?, panel = ?, installed_year = ?,
			 state = ?, notes = ?, updated_by = ?, updated_at = ? WHERE id = ? AND archived_at IS NULL`
		)
		.bind(
			v.name,
			v.kind,
			v.job,
			v.room,
			v.purpose,
			JSON.stringify(v.guides),
			v.photo,
			JSON.stringify(v.links),
			v.model,
			v.panel,
			v.installedYear,
			v.state,
			v.notes,
			by,
			now.toISOString(),
			id
		)
		.run();
	if (!done.meta?.changes) return { ok: false, missing: true };
	await audit(db, by, 'gear.change', { id, state: v.state });
	return { ok: true, id };
}

export async function setGearState(
	db: D1Database,
	by: string,
	id: string,
	state: GearState,
	now = new Date()
): Promise<boolean> {
	const done = await db
		.prepare(
			`UPDATE gear SET state = ?, updated_by = ?, updated_at = ? WHERE id = ? AND archived_at IS NULL`
		)
		.bind(state, by, now.toISOString(), id)
		.run();
	if (!done.meta?.changes) return false;
	await audit(db, by, 'gear.state', { id, state });
	return true;
}

/** Hides an item (its sticker then says it has been retired), or brings it back. */
export async function setGearArchived(
	db: D1Database,
	by: string,
	id: string,
	archived: boolean,
	now = new Date()
): Promise<boolean> {
	const at = archived ? now.toISOString() : null;
	const done = await db
		.prepare(
			`UPDATE gear SET archived_at = ?, archived_by = ?, updated_by = ?, updated_at = ?
			 WHERE id = ? AND archived_at IS ${archived ? 'NULL' : 'NOT NULL'}`
		)
		.bind(at, archived ? by : null, by, now.toISOString(), id)
		.run();
	if (!done.meta?.changes) return false;
	await audit(db, by, archived ? 'gear.archive' : 'gear.unarchive', { id });
	return true;
}

/** The picture an <img> needs for a gear photo. */
export interface GearPhoto {
	src: string;
	srcset: string;
	alt: string;
	width: number;
	height: number;
	objectPosition: string;
}

/** The pictures for these items' photos, keyed by the `media:<id>` they hold. One query. */
export async function gearPhotos(
	db: D1Database,
	items: { photo: string }[]
): Promise<Record<string, GearPhoto>> {
	const ids = items.filter((i) => i.photo).map((i) => i.photo.slice('media:'.length));
	const out: Record<string, GearPhoto> = {};
	if (!ids.length) return out;
	for (const [id, m] of await getMediaMany(db, ids))
		if (m.status === 'active' && m.kind === 'image') out[`media:${id}`] = mediaImage(m);
	return out;
}
