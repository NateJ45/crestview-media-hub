// Pure parts of scripts/wiki-seed.mjs, split out so they can be unit tested
// (src/lib/wiki/seed.spec.ts). No file access in here.
import { createHash } from 'node:crypto';

export const ASSET_MAX = 700 * 1024;
export const IMPORT_NAME = 'Import';
export const IMPORT_NOTE = "Imported from the team's guides";
/** D1 refuses statements over about 100 KB, so blobs are written in pieces. */
export const CHUNK_BYTES = 40_000;

const MIME = {
	'.png': 'image/png',
	'.jpg': 'image/jpeg',
	'.jpeg': 'image/jpeg',
	'.webp': 'image/webp',
	'.gif': 'image/gif',
	'.svg': 'image/svg+xml'
};

/** The image type for a file name, or null if the wiki does not take it. */
export function mimeFor(name) {
	const dot = name.lastIndexOf('.');
	return dot < 0 ? null : (MIME[name.slice(dot).toLowerCase()] ?? null);
}

/** A SQL string literal. */
export function sqlString(s) {
	return `'${String(s).replace(/\0/g, '').replace(/'/g, "''")}'`;
}

export const sqlNumber = (n) => (Number.isFinite(n) ? String(Math.trunc(n)) : '0');

/** The wiki's asset id for some bytes: first 24 hex characters of the SHA-256. */
export function assetIdFor(bytes) {
	return createHash('sha256').update(bytes).digest('hex').slice(0, 24);
}

// ---- Frontmatter ----

function unquote(v) {
	const s = v.trim();
	if (s.length >= 2 && ((s[0] === '"' && s.at(-1) === '"') || (s[0] === "'" && s.at(-1) === "'"))) {
		const inner = s.slice(1, -1);
		return s[0] === '"'
			? inner.replace(/\\"/g, '"').replace(/\\\\/g, '\\')
			: inner.replace(/''/g, "'");
	}
	return s;
}

/** Split "a, 'b, c', d" on commas outside quotes. */
function splitList(inner) {
	const out = [];
	let cur = '';
	let q = null;
	for (const ch of inner) {
		if (q) {
			cur += ch;
			if (ch === q) q = null;
		} else if (ch === '"' || ch === "'") {
			q = ch;
			cur += ch;
		} else if (ch === ',') {
			out.push(cur);
			cur = '';
		} else cur += ch;
	}
	out.push(cur);
	return out.map(unquote).filter((x) => x !== '');
}

/**
 * Read the simple frontmatter the drafts use: scalars, inline `[a, b]` lists, `- item` lists
 * and `>` / `|` blocks. Returns { meta, body }. No frontmatter gives an empty meta.
 */
export function parseFrontmatter(text) {
	const src = text.replace(/^﻿/, '').replace(/\r\n?/g, '\n');
	const m = /^---[ \t]*\n([\s\S]*?)\n---[ \t]*(?:\n|$)/.exec(src);
	if (!m) return { meta: {}, body: src };
	const meta = {};
	const lines = m[1].split('\n');
	for (let i = 0; i < lines.length; i++) {
		const line = lines[i];
		const kv = /^([A-Za-z_][\w-]*):[ \t]*(.*)$/.exec(line);
		if (!kv) continue;
		const key = kv[1];
		const rest = kv[2].trim();
		if (rest === '' || rest === '>' || rest === '|' || rest === '>-' || rest === '|-') {
			const block = [];
			while (i + 1 < lines.length && (/^\s+\S/.test(lines[i + 1]) || /^-\s/.test(lines[i + 1]))) {
				block.push(lines[++i]);
			}
			if (rest === '' && block.length && block.every((b) => /^\s*-\s/.test(b))) {
				meta[key] = block.map((b) => unquote(b.replace(/^\s*-\s+/, '')));
			} else if (rest === '') {
				meta[key] = block.length ? block.map((b) => b.trim()).join(' ') : '';
			} else {
				const joiner = rest.startsWith('|') ? '\n' : ' ';
				meta[key] = block.map((b) => b.trim()).join(joiner);
			}
		} else if (rest.startsWith('[') && rest.endsWith(']')) {
			meta[key] = splitList(rest.slice(1, -1));
		} else {
			meta[key] = unquote(rest);
		}
	}
	return { meta, body: src.slice(m[0].length).replace(/^\n+/, '') };
}

/** Turn a frontmatter value into a list of strings. */
export function asList(v) {
	if (Array.isArray(v)) return v.map(String);
	if (v == null || v === '') return [];
	return [String(v)];
}

// ---- Slugs ----

/** `sound/desk-basics.md` -> `sound/desk-basics`; `sound/index.md` -> `sound`. */
export function slugFor(relPath) {
	let p = relPath
		.replace(/\\/g, '/')
		.replace(/^\.?\//, '')
		.replace(/\.md$/i, '');
	if (p === 'index') return '';
	if (p.endsWith('/index')) p = p.slice(0, -'/index'.length);
	return p;
}

export const SLUG_SHAPE = /^[a-z0-9-]+(\/[a-z0-9-]+)*$/;

/** The slug of the nearest existing page above this one (its parent folder), or null. */
export function parentSlugFor(slug, allSlugs) {
	const set = allSlugs instanceof Set ? allSlugs : new Set(allSlugs);
	let p = slug;
	while (p.includes('/')) {
		p = p.slice(0, p.lastIndexOf('/'));
		if (set.has(p)) return p;
	}
	return null;
}

// ---- Images ----

const IMG_REF = /\]\(\s*<?((?:\.{1,2}\/)*assets\/[^)>]+?)>?(\s+"[^"]*")?\s*\)/g;

/** File names (inside assets/) a body refers to. */
export function referencedAssets(body) {
	const out = new Set();
	for (const m of body.matchAll(IMG_REF))
		out.add(safeDecode(m[1].replace(/^(?:\.{1,2}\/)*assets\//, '')));
	return out;
}

function safeDecode(s) {
	try {
		return decodeURIComponent(s);
	} catch {
		return s;
	}
}

/** Rewrite `assets/<file>` image paths to `/wiki/asset/<id>`. `ids` maps file name to id. */
export function rewriteImages(body, ids) {
	return body.replace(IMG_REF, (whole, path, title) => {
		const name = safeDecode(path.replace(/^(?:\.{1,2}\/)*assets\//, ''));
		const id = ids.get(name);
		return id ? `](/wiki/asset/${id}${title ?? ''})` : whole;
	});
}

// ---- SQL ----

const META = `json_object('area', area, 'jobs', json(jobs), 'symptoms', json(symptoms), 'ask', ask, 'parentId', parent_id, 'position', position)`;

/** INSERT then appended pieces for one image, safe to run twice (a finished row is left alone). */
export function assetSql(asset, now) {
	const { id, name, mime, bytes } = asset;
	const hex = (b) => Buffer.from(b).toString('hex');
	const first = bytes.subarray(0, CHUNK_BYTES);
	const out = [
		`INSERT OR IGNORE INTO wiki_assets (id, name, mime, bytes, size, created_by, created_at) VALUES (${sqlString(id)}, ${sqlString(name)}, ${sqlString(mime)}, X'${hex(first)}', ${bytes.length}, ${sqlString(IMPORT_NAME)}, ${sqlString(now)});`
	];
	for (let at = CHUNK_BYTES; at < bytes.length; at += CHUNK_BYTES) {
		out.push(
			`UPDATE wiki_assets SET bytes = CAST(bytes || X'${hex(bytes.subarray(at, at + CHUNK_BYTES))}' AS BLOB) WHERE id = ${sqlString(id)} AND length(bytes) = ${at};`
		);
	}
	return out;
}

/**
 * The statements for one page: upsert by slug (only over a row still marked 'Import', unless
 * `force`), then a revision if this run really wrote it (the row has this run's timestamp).
 * `page` = { slug, parentSlug, position, title, summary, area, jobs, symptoms, ask, body }.
 */
export function pageSql(page, now, force = false) {
	const s = sqlString;
	const where = force ? '' : ` WHERE wiki_pages.updated_by = ${s(IMPORT_NAME)}`;
	const upsert = `INSERT INTO wiki_pages (id, slug, parent_id, position, title, summary, area, jobs, symptoms, ask, body, created_at, updated_at, updated_by) VALUES (lower(hex(randomblob(16))), ${s(page.slug)}, ${page.parentSlug ? `(SELECT id FROM wiki_pages WHERE slug = ${s(page.parentSlug)})` : 'NULL'}, ${sqlNumber(page.position)}, ${s(page.title)}, ${s(page.summary)}, ${s(page.area)}, ${s(JSON.stringify(page.jobs))}, ${s(JSON.stringify(page.symptoms))}, ${s(page.ask)}, ${s(page.body)}, ${s(now)}, ${s(now)}, ${s(IMPORT_NAME)}) ON CONFLICT(slug) DO UPDATE SET parent_id = excluded.parent_id, position = excluded.position, title = excluded.title, summary = excluded.summary, area = excluded.area, jobs = excluded.jobs, symptoms = excluded.symptoms, ask = excluded.ask, body = excluded.body, updated_at = excluded.updated_at, updated_by = excluded.updated_by${where};`;
	// The row is this run's own write only if it carries this run's timestamp and Import, and
	// the body has the length we wrote. (A length, not the text, keeps the statement small.)
	const revision = `INSERT INTO wiki_revisions (page_id, title, summary, body, meta, note, edited_by, edited_at) SELECT id, title, summary, body, ${META}, ${s(IMPORT_NOTE)}, ${s(IMPORT_NAME)}, ${s(now)} FROM wiki_pages WHERE slug = ${s(page.slug)} AND updated_at = ${s(now)} AND updated_by = ${s(IMPORT_NAME)} AND length(body) = ${[...page.body.replace(/\0/g, '')].length};`;
	return [upsert, revision];
}
