// Pure parts of scripts/booth-import.mjs, split out so they can be unit tested
// (src/lib/server/booth-import.spec.ts). No file access in here.
//
// The checks MIRROR cleanGearInput (src/lib/gear.ts) and cleanPanic (src/lib/panic.ts), because
// Node cannot load those TypeScript files through the #lib alias. The spec runs the real checks
// over the same rows and fails if the two ever disagree. When you change a limit or a list in
// gear.ts or panic.ts, change it here too.
import { createHash } from 'node:crypto';
import { bumpSql } from './data-version-lib.mjs';

export const IMPORT_BY = 'booth-import';
export const IMPORT_NOTE = 'Booth import';

const GEAR_KINDS = [
	'desk',
	'mic',
	'speaker',
	'camera',
	'computer',
	'switcher',
	'screen',
	'cable',
	'stream',
	'light',
	'other'
];
const GEAR_JOBS = ['sound', 'pp', 'cam', 'stream', 'photo', 'video'];
const GEAR_STATES = ['working', 'watch', 'out'];
const GEAR_LIMITS = { name: 60, room: 40, purpose: 300, notes: 1000, guides: 6 };
const PANIC_LIMITS = { title: 80, tries: 5, step: 110, grab: 60, fallback: 220, gear: 6 };

const ID_ALPHABET = '23456789abcdefghjkmnpqrstuvwxyz';
export const GEAR_ID_RE = /^[23456789abcdefghjkmnpqrstuvwxyz]{6}$/;
const GUIDE_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*(?:\/[a-z0-9]+(?:-[a-z0-9]+)*)*$/;
const PANIC_SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** The keys a gear row may carry. Anything else has no column and is dropped (and reported). */
export const GEAR_KEYS = [
	'id',
	'name',
	'kind',
	'job',
	'room',
	'purpose',
	'guides',
	'state',
	'notes'
];
/** The keys a panic card may carry. */
export const PANIC_KEYS = ['slug', 'title', 'job', 'tries', 'grab', 'gear', 'fallback'];

export const sqlString = (s) => `'${String(s).replaceAll("'", "''")}'`;
const oneLine = (s) => String(s).replace(/\s+/g, ' ').trim();
const isText = (v) => typeof v === 'string';

/** Derives a stable sticker id from name and room, so a re-run finds the same row. */
export function gearIdFor(name, room, salt = 0) {
	const digest = createHash('sha256')
		.update(`${oneLine(name).toLowerCase()}|${oneLine(room).toLowerCase()}|${salt}`)
		.digest();
	return Array.from(digest.subarray(0, 6), (b) => ID_ALPHABET[b % ID_ALPHABET.length]).join('');
}

const extraKeys = (row, allowed) => Object.keys(row).filter((k) => !allowed.includes(k));

/** Checks one gear row. Returns { value } or { problems: string[] }, plus `dropped` keys. */
export function checkGearRow(row) {
	if (!row || typeof row !== 'object' || Array.isArray(row))
		return { problems: ['Not an object.'], dropped: [] };
	const problems = [];
	const dropped = extraKeys(row, GEAR_KEYS);
	for (const k of ['name', 'kind', 'job', 'room', 'purpose', 'state', 'notes', 'id']) {
		if (row[k] !== undefined && !isText(row[k])) problems.push(`${k}: must be text.`);
	}
	if (row.guides !== undefined && !(Array.isArray(row.guides) && row.guides.every(isText)))
		problems.push('guides: must be a list of guide slugs.');
	if (problems.length) return { problems, dropped };

	const name = oneLine(row.name ?? '');
	const room = oneLine(row.room ?? '');
	const purpose = (row.purpose ?? '').trim();
	const notes = (row.notes ?? '').trim();
	const kind = row.kind ?? '';
	const job = row.job ?? '';
	const state = row.state ?? 'working';
	const guides = [...new Set((row.guides ?? []).filter(Boolean))];
	const id = row.id ?? '';

	if (!name) problems.push('name: missing.');
	else if (name.length > GEAR_LIMITS.name)
		problems.push(`name: over ${GEAR_LIMITS.name} characters.`);
	if (!GEAR_KINDS.includes(kind)) problems.push(`kind: "${kind}" is not one of the app's kinds.`);
	if (job && !GEAR_JOBS.includes(job)) problems.push(`job: "${job}" is not one of the app's jobs.`);
	if (room.length > GEAR_LIMITS.room) problems.push(`room: over ${GEAR_LIMITS.room} characters.`);
	if (purpose.length > GEAR_LIMITS.purpose)
		problems.push(`purpose: over ${GEAR_LIMITS.purpose} characters.`);
	if (notes.length > GEAR_LIMITS.notes)
		problems.push(`notes: over ${GEAR_LIMITS.notes} characters.`);
	if (guides.length > GEAR_LIMITS.guides || guides.some((g) => !GUIDE_RE.test(g)))
		problems.push(`guides: up to ${GEAR_LIMITS.guides} slugs like "area/page".`);
	if (!GEAR_STATES.includes(state))
		problems.push(`state: "${state}" is not working, watch or out.`);
	if (id && !GEAR_ID_RE.test(id)) problems.push('id: must be 6 sticker-safe characters.');
	if (problems.length) return { problems, dropped };
	// photo is never imported (a leader picks it from the library): the column keeps its default.
	return {
		value: {
			id,
			name,
			kind,
			job,
			room,
			purpose,
			guides,
			photo: '',
			// Model, links and panel are never imported: a leader adds them on the Gear page.
			model: '',
			links: [],
			panel: '',
			installedYear: null,
			state,
			notes
		},
		dropped
	};
}

/** Checks one panic card. Returns { value } or { problems }, plus `dropped` keys. */
export function checkPanicRow(row) {
	if (!row || typeof row !== 'object' || Array.isArray(row))
		return { problems: ['Not an object.'], dropped: [] };
	const problems = [];
	const dropped = extraKeys(row, PANIC_KEYS);
	for (const k of ['slug', 'title', 'job', 'grab', 'fallback']) {
		if (row[k] !== undefined && !isText(row[k])) problems.push(`${k}: must be text.`);
	}
	if (row.tries !== undefined && !Array.isArray(row.tries)) problems.push('tries: must be a list.');
	if (row.gear !== undefined && !(Array.isArray(row.gear) && row.gear.every(isText)))
		problems.push('gear: must be a list of gear ids.');
	if (problems.length) return { problems, dropped };

	const title = oneLine(row.title ?? '');
	const grab = oneLine(row.grab ?? '');
	const fallback = oneLine(row.fallback ?? '');
	const job = row.job ?? '';
	const tries = (row.tries ?? [])
		.map((t) =>
			typeof t === 'string'
				? { text: oneLine(t), guide: '' }
				: { text: oneLine(t?.text ?? ''), guide: oneLine(t?.guide ?? '') }
		)
		.filter((t) => t.text);
	const gear = [...new Set((row.gear ?? []).filter(Boolean))];
	const slug = row.slug ?? '';

	if (!title) problems.push('title: missing.');
	else if (title.length > PANIC_LIMITS.title)
		problems.push(`title: over ${PANIC_LIMITS.title} characters.`);
	if (!slug || slug.length > 60 || !PANIC_SLUG_RE.test(slug))
		problems.push('slug: needs lowercase letters, numbers and hyphens (60 at most).');
	if (job && !GEAR_JOBS.includes(job)) problems.push(`job: "${job}" is not one of the app's jobs.`);
	if (!tries.length) problems.push('tries: needs at least one step.');
	else if (tries.length > PANIC_LIMITS.tries)
		problems.push(`tries: ${PANIC_LIMITS.tries} at most.`);
	else if (tries.some((t) => t.text.length > PANIC_LIMITS.step))
		problems.push(`tries: a step is over ${PANIC_LIMITS.step} characters.`);
	else if (tries.some((t) => t.guide && !GUIDE_RE.test(t.guide)))
		problems.push('tries: a guide link is not a slug.');
	if (!grab) problems.push('grab: missing.');
	else if (grab.length > PANIC_LIMITS.grab)
		problems.push(`grab: over ${PANIC_LIMITS.grab} characters.`);
	if (gear.length > PANIC_LIMITS.gear) problems.push(`gear: ${PANIC_LIMITS.gear} at most.`);
	if (gear.some((g) => !GEAR_ID_RE.test(g))) problems.push('gear: entries must be gear ids.');
	if (!fallback) problems.push('fallback: missing.');
	else if (fallback.length > PANIC_LIMITS.fallback)
		problems.push(`fallback: over ${PANIC_LIMITS.fallback} characters.`);
	if (problems.length) return { problems, dropped };
	return { value: { slug, title, job, tries, grab, gear, fallback }, dropped };
}

const notAList = () => ({
	ok: [],
	skipped: [{ index: 0, problems: ['The file is not a list.'] }],
	dropped: {},
	warnings: []
});

/**
 * Validates a whole gear file. Gives every valid row an id (given, or derived and made unique)
 * and skips rows that repeat another row's name and room.
 */
export function planGear(rows) {
	if (!Array.isArray(rows)) return notAList();
	const ok = [];
	const skipped = [];
	const dropped = {};
	const seenKey = new Map();
	const usedIds = new Set();
	rows.forEach((row, index) => {
		const r = checkGearRow(row);
		for (const k of r.dropped) dropped[k] = (dropped[k] ?? 0) + 1;
		if (!r.value) return skipped.push({ index, problems: r.problems });
		const key = `${r.value.name.toLowerCase()}|${r.value.room.toLowerCase()}`;
		if (seenKey.has(key))
			return skipped.push({
				index,
				problems: [`Same name and room as row ${seenKey.get(key) + 1}.`]
			});
		let id = r.value.id;
		if (id && usedIds.has(id))
			return skipped.push({ index, problems: ['id: already used by an earlier row.'] });
		if (!id) {
			id = gearIdFor(r.value.name, r.value.room);
			for (let salt = 1; usedIds.has(id); salt++) id = gearIdFor(r.value.name, r.value.room, salt);
		}
		seenKey.set(key, index);
		usedIds.add(id);
		ok.push({ index, value: { ...r.value, id } });
	});
	return { ok, skipped, dropped, warnings: [] };
}

/** Validates a whole panic file; skips repeated slugs. `gearIds` (optional) warns about unknown gear. */
export function planPanic(rows, gearIds = null) {
	if (!Array.isArray(rows)) return notAList();
	const ok = [];
	const skipped = [];
	const warnings = [];
	const dropped = {};
	const seen = new Map();
	rows.forEach((row, index) => {
		const r = checkPanicRow(row);
		for (const k of r.dropped) dropped[k] = (dropped[k] ?? 0) + 1;
		if (!r.value) return skipped.push({ index, problems: r.problems });
		if (seen.has(r.value.slug))
			return skipped.push({ index, problems: [`Same slug as row ${seen.get(r.value.slug) + 1}.`] });
		seen.set(r.value.slug, index);
		if (gearIds) {
			const missing = r.value.gear.filter((g) => !gearIds.has(g));
			if (missing.length)
				warnings.push(
					`Row ${index + 1}: ${missing.length} gear id(s) not in the gear file (the card hides them until they exist).`
				);
		}
		ok.push({ index, value: r.value });
	});
	return { ok, skipped, dropped, warnings };
}

/**
 * Upsert for one gear row. Keyed on id; only a row this script last wrote (and that nobody has
 * archived) is updated, so a coordinator's edit is never overwritten, and nothing is deleted.
 */
export function gearSql(g, at) {
	const q = sqlString;
	return `INSERT INTO gear (id, name, kind, job, room, purpose, guides, state, notes, created_by, created_at, updated_by, updated_at)
VALUES (${q(g.id)}, ${q(g.name)}, ${q(g.kind)}, ${q(g.job)}, ${q(g.room)}, ${q(g.purpose)}, ${q(JSON.stringify(g.guides))}, ${q(g.state)}, ${q(g.notes)}, ${q(IMPORT_BY)}, ${q(at)}, ${q(IMPORT_BY)}, ${q(at)})
ON CONFLICT (id) DO UPDATE SET name = excluded.name, kind = excluded.kind, job = excluded.job, room = excluded.room,
  purpose = excluded.purpose, guides = excluded.guides, state = excluded.state, notes = excluded.notes, updated_at = excluded.updated_at
WHERE gear.updated_by = ${q(IMPORT_BY)} AND gear.archived_at IS NULL
  AND (gear.name != excluded.name OR gear.kind != excluded.kind OR gear.job != excluded.job OR gear.room != excluded.room
    OR gear.purpose != excluded.purpose OR gear.guides != excluded.guides OR gear.state != excluded.state OR gear.notes != excluded.notes);`;
}

/**
 * Upsert for one panic card (a `documents` row of kind 'panic', published in one step like
 * savePanicCard). Keyed on (kind, slug); only a card this script last wrote and that is not
 * archived is changed, and only when its words differ. A 'publish' revision is added for every
 * row this run created or changed.
 */
export function panicSql(c, at) {
	const q = sqlString;
	const meta = JSON.stringify({
		job: c.job,
		tries: c.tries,
		grab: c.grab,
		gear: c.gear,
		fallback: c.fallback
	});
	return [
		`INSERT INTO documents (id, kind, slug, status, title, body, meta, published_title, published_body, published_meta, published_at, published_by, created_at, created_by, updated_at, updated_by)
VALUES (${q(`booth-panic-${c.slug}`)}, 'panic', ${q(c.slug)}, 'published', ${q(c.title)}, '', ${q(meta)}, ${q(c.title)}, '', ${q(meta)}, ${q(at)}, ${q(IMPORT_BY)}, ${q(at)}, ${q(IMPORT_BY)}, ${q(at)}, ${q(IMPORT_BY)})
ON CONFLICT (kind, slug) DO UPDATE SET title = excluded.title, meta = excluded.meta, status = 'published',
  published_title = excluded.title, published_body = '', published_meta = excluded.meta,
  published_at = excluded.updated_at, published_by = excluded.updated_by, updated_at = excluded.updated_at, updated_by = excluded.updated_by
WHERE documents.updated_by = ${q(IMPORT_BY)} AND documents.status != 'archived'
  AND (documents.title != excluded.title OR documents.meta != excluded.meta);`,
		`INSERT INTO document_revisions (document_id, action, title, body, meta, note, edited_by, edited_at)
SELECT id, 'publish', title, body, meta, ${q(IMPORT_NOTE)}, ${q(IMPORT_BY)}, ${q(at)} FROM documents
WHERE kind = 'panic' AND slug = ${q(c.slug)} AND updated_by = ${q(IMPORT_BY)} AND updated_at = ${q(at)};`
	];
}

/** The whole script for a plan, gear first. */
export function buildSql(gearPlan, panicPlan, at) {
	return [
		...(gearPlan?.ok ?? []).map((r) => gearSql(r.value, at)),
		...(panicPlan?.ok ?? []).flatMap((r) => panicSql(r.value, at)),
		// Panic cards are documents, which the Workers keep between requests (data-version-lib.mjs).
		...((panicPlan?.ok ?? []).length ? bumpSql('documents') : [])
	].join('\n');
}

/** The database name from wrangler.jsonc (a plain regex, since the file has comments). */
export function d1NameFrom(jsonc) {
	const m = /"database_name"\s*:\s*"([^"]+)"/.exec(jsonc);
	return m ? m[1] : null;
}

/** Reads the argument list. Dry run unless --local or --remote. */
export function parseArgs(argv) {
	const out = { gearFile: null, panicFile: null, mode: 'dry', yesRemote: false, errors: [] };
	let local = false;
	let remote = false;
	for (let i = 0; i < argv.length; i++) {
		const a = argv[i];
		if (a === '--local') local = true;
		else if (a === '--remote') remote = true;
		else if (a === '--yes-remote') out.yesRemote = true;
		else if (a === '--panic') {
			out.panicFile = argv[++i] ?? null;
			if (!out.panicFile) out.errors.push('--panic needs a file path.');
		} else if (a.startsWith('--')) out.errors.push(`Unknown flag ${a}.`);
		else if (!out.gearFile) out.gearFile = a;
		else out.errors.push(`Unexpected argument ${a}.`);
	}
	if (local && remote) out.errors.push('Pick --local or --remote, not both.');
	if (remote && !out.yesRemote)
		out.errors.push(
			'--remote writes to the live database: it needs --yes-remote as well, and Nathan to say so first.'
		);
	if (out.yesRemote && !remote) out.errors.push('--yes-remote only goes with --remote.');
	if (!out.gearFile) out.errors.push('Give the path of the gear register JSON.');
	out.mode = remote ? 'remote' : local ? 'local' : 'dry';
	return out;
}
