// The working parts of scripts/library-import.mjs, apart from wrangler: check a manifest,
// work out what would be added, and write the SQL. docs/REFERENCE.md "Document library". Tested in
// src/lib/server/library-import.spec.ts with placeholder files.
import { createHash } from 'node:crypto';
import { cleanBody, cleanLibraryInput } from '../src/lib/library.ts';
import { cleanGearInput, newGearId } from '../src/lib/gear.ts';

const KEY_RE = /^[a-z0-9][a-z0-9._-]{0,99}$/;
/** A line on its own in a typed transcription that starts a new page. */
const PAGE_BREAK = /^[ \t]*--- page(?: \d+)? ---[ \t]*$/gm;
/** Characters of text per SQL statement: D1 refuses statements over 100 KB. */
const CHUNK = 12_000;

const sha = (data) => createHash('sha256').update(data).digest('hex');
export const importId = (key) => sha(`library:${key}`).slice(0, 12);

/** A path inside the manifest's folder, or null: no drive letters, no climbing out. */
export function safeRelative(path) {
	if (typeof path !== 'string' || !path) return null;
	const p = path.replace(/\\/g, '/');
	if (p.startsWith('/') || /^[a-z]:/i.test(p) || p.split('/').includes('..')) return null;
	return p;
}

const list = (v) => (Array.isArray(v) ? v.map(String) : []);
const str = (v) => (typeof v === 'string' ? v : '');

/**
 * What the manifest would add. Nothing is written here.
 *
 * - `readFile(relative)` gives a file's bytes, or null when it is not there.
 * - `readUpload(bytes, name)` is the hub's own check and text reader (library-files.ts).
 * - `gear` is what the database has now; `register` is an optional list of gear to add first.
 * - `existing` holds the import keys already in the library: those entries are left alone.
 */
export async function planImport({
	manifest,
	readFile,
	readUpload,
	gear = [],
	register = [],
	existing = new Set()
}) {
	const entries = Array.isArray(manifest) ? manifest : manifest?.items;
	const problems = [];
	const warnings = [];
	if (!Array.isArray(entries))
		return {
			items: [],
			gearToAdd: [],
			skipped: [],
			problems: ['The manifest should be a list.'],
			warnings
		};

	const byName = new Map(gear.map((g) => [g.name.toLowerCase(), g.id]));
	const gearToAdd = [];
	for (const g of register) {
		if (byName.has(String(g?.name ?? '').toLowerCase())) continue;
		const r = cleanGearInput({
			name: str(g.name),
			kind: str(g.kind),
			job: str(g.job),
			room: str(g.room),
			purpose: str(g.purpose),
			guides: list(g.guides),
			state: str(g.state) || 'working',
			notes: ''
		});
		if (!r.ok) {
			warnings.push(`Gear "${g?.name}" left out: ${Object.values(r.problems).join(' ')}`);
			continue;
		}
		const id = newGearId();
		gearToAdd.push({ id, ...r.value });
		byName.set(r.value.name.toLowerCase(), id);
	}

	const keys = new Set();
	for (const e of entries) {
		if (!KEY_RE.test(str(e?.key))) problems.push(`Bad or missing key: ${e?.key ?? '(none)'}`);
		else if (keys.has(e.key)) problems.push(`The key ${e.key} is used twice.`);
		else keys.add(e.key);
	}

	const items = [];
	const skipped = [];
	for (const e of entries) {
		const key = str(e?.key);
		if (!KEY_RE.test(key)) continue;
		if (existing.has(key)) {
			skipped.push(key);
			continue;
		}
		const say = (m) => problems.push(`${key}: ${m}`);
		const next = str(e.supersededBy);
		if (next && !keys.has(next) && !existing.has(next)) say(`supersededBy names no entry: ${next}`);
		const gearIds = [];
		for (const name of list(e.gear)) {
			const id = byName.get(name.toLowerCase());
			if (id) gearIds.push(id);
			else warnings.push(`${key}: no gear called "${name}", so it is not linked.`);
		}
		const checked = cleanLibraryInput({
			title: str(e.title),
			kind: str(e.kind),
			room: str(e.room),
			jobs: list(e.jobs),
			dated: str(e.date),
			source: str(e.from),
			summary: str(e.summary),
			link: str(e.link),
			model: str(e.model),
			status: str(e.status) || 'current',
			supersededBy: next ? importId(next) : '',
			visibility: str(e.visibility) || 'team',
			gear: gearIds.slice(0, 12),
			guides: list(e.guides)
		});
		if (!checked.ok) {
			for (const [field, message] of Object.entries(checked.problems)) say(`${field}: ${message}`);
			continue;
		}

		let file = null;
		let text = '';
		let from = '';
		if (e.file) {
			const path = safeRelative(e.file);
			const bytes = path ? await readFile(path) : null;
			if (!bytes) {
				say(`file not found: ${e.file}`);
				continue;
			}
			const up = await readUpload(bytes, path.split('/').pop());
			if (!up.ok) {
				say(up.problem);
				continue;
			}
			const id = importId(key);
			file = {
				path,
				key: `library/${id}/${sha(bytes).slice(0, 8)}/${up.name}`,
				name: up.name,
				type: up.type,
				size: bytes.length,
				pages: up.pages
			};
			text = cleanBody(up.text);
			from = text ? 'file' : '';
		}
		if (e.text) {
			const path = safeRelative(e.text);
			const bytes = path ? await readFile(path) : null;
			if (!bytes) {
				say(`transcription not found: ${e.text}`);
				continue;
			}
			const typed = cleanBody(
				new TextDecoder().decode(bytes).replace(/\r\n?/g, '\n').replace(PAGE_BREAK, '\f')
			);
			if (typed) {
				text = typed;
				from = 'typed';
			}
		}
		if (!file && !text && !checked.value.link) say('needs a file, a transcription or a link.');
		items.push({ key, id: importId(key), ...checked.value, file, body: text, bodyFrom: from });
	}
	return { items, gearToAdd, skipped, problems, warnings };
}

/** A text value that no SQL splitter can misread: quotes, semicolons and BEGIN included. */
export const sqlText = (s) =>
	s ? `CAST(X'${Buffer.from(String(s), 'utf8').toString('hex')}' AS TEXT)` : `''`;

function chunks(s) {
	const out = [];
	let at = 0;
	while (at < s.length) {
		let end = Math.min(s.length, at + CHUNK);
		// Never split a surrogate pair.
		const code = s.charCodeAt(end - 1);
		if (end < s.length && code >= 0xd800 && code <= 0xdbff) end--;
		out.push(s.slice(at, end));
		at = end;
	}
	return out;
}

/** The statements that add the plan: gear first, then each document and its text. */
export function planSql(plan, now = new Date().toISOString(), by = 'Import') {
	const q = sqlText;
	const json = (v) => q(JSON.stringify(v));
	const audit = (action, detail) =>
		`INSERT INTO audit (at, who, action, detail) VALUES (${q(now)}, ${q(by)}, ${q(action)}, ${json(detail)});`;
	const sql = [];
	for (const g of plan.gearToAdd) {
		sql.push(
			`INSERT OR IGNORE INTO gear (id, name, kind, job, room, purpose, guides, state, notes, created_by, created_at, updated_by, updated_at) VALUES (${q(g.id)}, ${q(g.name)}, ${q(g.kind)}, ${q(g.job)}, ${q(g.room)}, ${q(g.purpose)}, ${json(g.guides)}, ${q(g.state)}, '', ${q(by)}, ${q(now)}, ${q(by)}, ${q(now)});`,
			audit('gear.add', { id: g.id, name: g.name })
		);
	}
	for (const i of plan.items) {
		const f = i.file;
		const [first = '', ...rest] = chunks(i.body);
		sql.push(
			`INSERT OR IGNORE INTO library_items (id, title, kind, room, jobs, dated, source, summary, body, body_from, link, model, status, superseded_by, visibility, gear, guides, file_key, file_name, file_type, file_size, pages, import_key, created_at, created_by, updated_at, updated_by) VALUES (${q(i.id)}, ${q(i.title)}, ${q(i.kind)}, ${q(i.room)}, ${json(i.jobs)}, ${q(i.dated)}, ${q(i.source)}, ${q(i.summary)}, ${q(first)}, ${q(i.bodyFrom)}, ${q(i.link)}, ${q(i.model)}, ${q(i.status)}, ${i.supersededBy ? q(i.supersededBy) : 'NULL'}, ${q(i.visibility)}, ${json(i.gear)}, ${json(i.guides)}, ${q(f?.key ?? '')}, ${q(f?.name ?? '')}, ${q(f?.type ?? '')}, ${f?.size ?? 0}, ${f?.pages ?? 0}, ${q(i.key)}, ${q(now)}, ${q(by)}, ${q(now)}, ${q(by)});`
		);
		for (const part of rest)
			sql.push(`UPDATE library_items SET body = body || ${q(part)} WHERE id = ${q(i.id)};`);
		sql.push(audit('library.add', { id: i.id, title: i.title, visibility: i.visibility }));
	}
	return sql;
}
