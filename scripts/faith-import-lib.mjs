// Turns the public-domain faith texts into `documents` rows (kind `faith`), for faith-import.mjs.
// Pure: sources in, rows and problems out. The slugs and shapes are the ones in src/lib/faith/texts.ts
// (keep them in step; faith-import.spec.ts runs the readers over what this builds). Source files
// live OUTSIDE the repo (../crestview-church/Media/faith-sources/); nothing here fetches anything.

export const META_LIMIT = 100_000;
export const PSALTER_CHUNK = 30;

const MM = (n) => String(n).padStart(2, '0');
const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);

/** The files the importer looks for, by name, and what each becomes. */
export const SOURCE_FILES = [
	'spurgeon-morning.json',
	'spurgeon-evening.json',
	'mcheyne.json',
	'westminster-shorter-catechism.json',
	'heidelberg.json',
	'creeds.json',
	'bcp-collects.json',
	'matthew-henry-prayer.json',
	'bcp-office.json',
	'bcp-devotions.json',
	'bcp-psalter.json',
	'bcp-lectionary.json'
];

/**
 * @param {Record<string, unknown>} src parsed source files by file name (missing ones are skipped)
 * @returns {{ docs: { slug: string, title: string, meta: object }[], problems: string[] }}
 */
export function buildDocs(src) {
	const docs = [];
	const problems = [];
	const add = (slug, title, meta) => {
		const size = JSON.stringify(meta).length;
		if (size > META_LIMIT)
			problems.push(`${slug}: ${size} characters is over the ${META_LIMIT} limit`);
		else docs.push({ slug, title, meta });
	};

	// Spurgeon: { "MM-DD": { ref, text } } cut into one document per month (day = DD).
	for (const [file, part, title] of [
		['spurgeon-morning.json', 'morning', 'Spurgeon, Morning'],
		['spurgeon-evening.json', 'evening', 'Spurgeon, Evening']
	]) {
		const all = src[file];
		if (all === undefined) continue;
		if (!isObj(all)) {
			problems.push(`${file}: expected an object keyed by MM-DD`);
			continue;
		}
		const months = {};
		for (const [key, v] of Object.entries(all)) {
			const m = /^(\d{2})-(\d{2})$/.exec(key);
			if (!m || !isObj(v) || typeof v.text !== 'string' || !v.text.trim()) {
				problems.push(`${file}: bad day ${key}`);
				continue;
			}
			(months[m[1]] ??= {})[m[2]] = { ref: String(v.ref ?? ''), text: v.text.trim() };
		}
		for (const [mm, days] of Object.entries(months))
			add(`spurgeon-${part}-${mm}`, `${title}, month ${mm}`, { days });
	}

	const list = (file, slug, title, key, check) => {
		const v = src[file];
		if (v === undefined) return;
		if (!Array.isArray(v) || !v.length || !v.every(check)) {
			problems.push(`${file}: expected a list of well-formed items`);
			return;
		}
		add(slug, title, { [key]: v });
	};
	const text = (x) => typeof x === 'string' && x.trim().length > 0;

	if (src['mcheyne.json'] !== undefined) {
		const v = src['mcheyne.json'];
		if (!isObj(v) || !Object.values(v).every((d) => Array.isArray(d) && d.every(text)))
			problems.push('mcheyne.json: expected { "MM-DD": ["Genesis 1", ...] }');
		else add('mcheyne', "M'Cheyne reading plan", { days: v });
	}
	list(
		'westminster-shorter-catechism.json',
		'westminster-shorter-catechism',
		'Westminster Shorter Catechism',
		'items',
		(x) => isObj(x) && text(x.q) && text(x.a) && Array.isArray(x.proofs ?? [])
	);
	list(
		'heidelberg.json',
		'heidelberg-catechism',
		'Heidelberg Catechism (Schaff)',
		'days',
		(x) => isObj(x) && Array.isArray(x.qa) && x.qa.every((q) => isObj(q) && text(q.q) && text(q.a))
	);
	list('creeds.json', 'creeds', 'Creeds', 'items', (x) => isObj(x) && text(x.id) && text(x.text));
	list(
		'matthew-henry-prayer.json',
		'matthew-henry-prayer',
		'Matthew Henry, A Method for Prayer',
		'items',
		(x) => isObj(x) && text(x.text)
	);
	list(
		'bcp-devotions.json',
		'bcp-devotions',
		'BCP Daily Devotions',
		'items',
		(x) => isObj(x) && text(x.text)
	);

	if (src['bcp-collects.json'] !== undefined) {
		const v = src['bcp-collects.json'];
		if (!isObj(v) || !Object.values(v).every((c) => isObj(c) && text(c.text)))
			problems.push('bcp-collects.json: expected { "advent-1": { title, text }, ... }');
		else add('bcp-collects', 'BCP collects', { items: v });
	}
	if (src['bcp-office.json'] !== undefined) {
		const v = src['bcp-office.json'];
		const ok =
			isObj(v) &&
			Object.entries(v).every(
				([id, o]) =>
					['morning', 'noonday', 'evening', 'compline'].includes(id) &&
					isObj(o) &&
					Array.isArray(o.parts) &&
					o.parts.every((p) => isObj(p) && text(p.text))
			);
		if (!ok)
			problems.push(
				'bcp-office.json: expected { morning|noonday|evening|compline: { name, parts: [{ heading, text }] } }'
			);
		else add('bcp-office', 'BCP Daily Office', { offices: v });
	}
	if (src['bcp-psalter.json'] !== undefined) {
		const v = src['bcp-psalter.json'];
		if (!isObj(v) || !Object.values(v).every((p) => isObj(p) && text(p.text)))
			problems.push('bcp-psalter.json: expected { "23": { title, text }, ... }');
		else {
			const chunks = {};
			for (const [n, p] of Object.entries(v)) {
				const c = Math.floor((Number(n) - 1) / PSALTER_CHUNK) + 1;
				if (!(c >= 1 && c <= 5)) {
					problems.push(`bcp-psalter.json: psalm ${n} is not 1 to 150`);
					continue;
				}
				(chunks[c] ??= {})[n] = { title: String(p.title ?? ''), text: p.text };
			}
			for (const [c, psalms] of Object.entries(chunks))
				add(`bcp-psalter-${c}`, `BCP Psalter, part ${c}`, { psalms });
		}
	}
	if (src['bcp-lectionary.json'] !== undefined) {
		const v = src['bcp-lectionary.json'];
		if (!isObj(v) || !Object.keys(v).every((k) => /^\d{2}-\d{2}$/.test(k)))
			problems.push(
				'bcp-lectionary.json: expected { "MM-DD": { morning: { psalms, lessons }, evening: {...} } }'
			);
		else add('bcp-lectionary', 'BCP Daily Office readings', { days: v });
	}
	return { docs, problems };
}

export const sqlQ = (s) => `'${String(s).replace(/\0/g, '').replace(/'/g, "''")}'`;

/** The upsert for one document: published, owned by 'Import', never over a person's later edit. */
export function docSql(d, now, force = false) {
	const IMPORT = 'Import';
	const meta = JSON.stringify(d.meta);
	const where = force ? '' : ` WHERE documents.updated_by = ${sqlQ(IMPORT)}`;
	return [
		`INSERT INTO documents (id, kind, slug, status, title, body, meta, published_title, published_body, published_meta, published_at, published_by, created_at, created_by, updated_at, updated_by) VALUES (lower(hex(randomblob(16))), 'faith', ${sqlQ(d.slug)}, 'published', ${sqlQ(d.title)}, '', ${sqlQ(meta)}, ${sqlQ(d.title)}, '', ${sqlQ(meta)}, ${sqlQ(now)}, ${sqlQ(IMPORT)}, ${sqlQ(now)}, ${sqlQ(IMPORT)}, ${sqlQ(now)}, ${sqlQ(IMPORT)}) ON CONFLICT(kind, slug) DO UPDATE SET status = 'published', title = excluded.title, meta = excluded.meta, published_title = excluded.published_title, published_body = excluded.published_body, published_meta = excluded.published_meta, published_at = excluded.published_at, published_by = excluded.published_by, updated_at = excluded.updated_at, updated_by = excluded.updated_by${where};`,
		`INSERT INTO document_revisions (document_id, action, title, body, meta, note, edited_by, edited_at) SELECT id, 'publish', title, body, meta, 'Imported faith text', ${sqlQ(IMPORT)}, ${sqlQ(now)} FROM documents WHERE kind = 'faith' AND slug = ${sqlQ(d.slug)} AND updated_at = ${sqlQ(now)} AND updated_by = ${sqlQ(IMPORT)};`
	];
}

export { MM };
