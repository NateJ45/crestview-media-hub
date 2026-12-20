// Turn the wiki drafts into ONE SQL file for `wrangler d1 execute <db> --file <out.sql>`.
//
//   node scripts/wiki-seed.mjs <draftsDir> <out.sql> [--force]
//
// Reads <draftsDir>/pages/**/*.md (frontmatter: title, area, order, jobs, summary, symptoms,
// ask; sources, confidence and check are ignored, except that check: flags are listed) and
// the images in <draftsDir>/assets that the pages use. Pages are upserted by slug and only
// overwrite a row whose updated_by is still 'Import' (unless --force). It prints counts and
// check: flags, never page text. Writing the SQL touches no database.
import { bumpSql } from './data-version-lib.mjs';
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import {
	ASSET_MAX,
	SLUG_SHAPE,
	asList,
	assetIdFor,
	assetSql,
	mimeFor,
	pageSql,
	parentSlugFor,
	parseFrontmatter,
	referencedAssets,
	rewriteImages,
	slugFor,
	sqlString
} from './wiki-seed-lib.mjs';
import { imageSize } from '../src/lib/editor/image-size.ts';

const args = process.argv.slice(2);
const force = args.includes('--force');
const [draftsDir, outFile] = args.filter((a) => !a.startsWith('--'));
if (!draftsDir || !outFile) {
	console.error('Usage: node scripts/wiki-seed.mjs <draftsDir> <out.sql> [--force]');
	process.exit(2);
}

function walk(dir) {
	return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
		e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]
	);
}

const pagesDir = resolve(draftsDir, 'pages');
const assetsDir = resolve(draftsDir, 'assets');
const files = walk(pagesDir)
	.filter((f) => f.toLowerCase().endsWith('.md'))
	.sort();
if (!files.length) {
	console.error(`No .md files under ${pagesDir}`);
	process.exit(1);
}

const problems = [];
const parsed = [];
for (const f of files) {
	const rel = relative(pagesDir, f);
	const slug = slugFor(rel);
	if (!slug || !SLUG_SHAPE.test(slug)) {
		problems.push(
			`${rel}: the path does not make a valid slug (lowercase letters, numbers, dashes)`
		);
		continue;
	}
	const { meta, body } = parseFrontmatter(readFileSync(f, 'utf8'));
	const title = String(meta.title ?? '').trim();
	if (!title) problems.push(`${rel}: no title in the frontmatter`);
	parsed.push({ rel, slug, meta, body, title });
}
const seen = new Set();
for (const p of parsed) {
	if (seen.has(p.slug)) problems.push(`${p.rel}: slug "${p.slug}" is used twice`);
	seen.add(p.slug);
}

// Images the pages use.
const wanted = new Set();
for (const p of parsed) for (const n of referencedAssets(p.body)) wanted.add(n);
const assets = new Map();
const unreadable = [];
for (const name of wanted) {
	const path = join(assetsDir, name);
	let bytes;
	try {
		if (!statSync(path).isFile()) throw new Error('not a file');
		bytes = readFileSync(path);
	} catch {
		unreadable.push(name);
		continue;
	}
	const mime = mimeFor(name);
	if (!mime) {
		problems.push(`assets/${name}: not a png, jpeg, webp, gif or svg`);
		continue;
	}
	if (bytes.length > ASSET_MAX) {
		problems.push(
			`assets/${name}: ${Math.round(bytes.length / 1024)} KB is over the ${ASSET_MAX / 1024} KB limit. Resize or compress it, then run again.`
		);
		continue;
	}
	assets.set(name, { id: assetIdFor(bytes), name, mime, bytes });
}

if (problems.length) {
	console.error('Not written. Fix these first:');
	for (const p of problems) console.error(`  - ${p}`);
	process.exit(1);
}

const now = new Date().toISOString();
const ids = new Map([...assets].map(([n, a]) => [n, a.id]));
const slugs = new Set(parsed.map((p) => p.slug));
// Parents first, so a child's parent lookup finds its row.
parsed.sort(
	(a, b) => a.slug.split('/').length - b.slug.split('/').length || a.slug.localeCompare(b.slug)
);

const sql = [
	`-- wiki import ${now}. Pages upsert by slug${force ? ' (FORCE: overwrites edited pages)' : ''}.`
];
for (const a of assets.values()) {
	sql.push(...assetSql(a, now));
	// Its size in pixels, so the reader can reserve the space (migrations/0011).
	const size = imageSize(a.mime, a.bytes);
	if (size)
		sql.push(
			`UPDATE wiki_assets SET width = ${size.width}, height = ${size.height} WHERE id = ${sqlString(a.id)} AND width IS NULL;`
		);
}
const big = [];
const flags = [];
for (const p of parsed) {
	const order = Number.parseInt(String(p.meta.order ?? '0'), 10);
	const page = {
		slug: p.slug,
		parentSlug: parentSlugFor(p.slug, slugs),
		position: Number.isFinite(order) ? order : 0,
		title: p.title,
		summary: String(p.meta.summary ?? '').trim(),
		area: String(p.meta.area ?? '').trim(),
		jobs: asList(p.meta.jobs),
		symptoms: asList(p.meta.symptoms),
		ask: String(p.meta.ask ?? '').trim(),
		body: rewriteImages(p.body, ids).trim()
	};
	const statements = pageSql(page, now, force);
	if (statements.some((s) => Buffer.byteLength(s) > 90_000)) big.push(p.slug);
	sql.push(...statements);
	for (const c of asList(p.meta.check)) flags.push(`${p.slug}: ${c}`);
}

// Running Workers keep the guides in memory (timing.ts SHARED_TABLES): tell them to read again.
sql.push(...bumpSql('wiki_pages'));
writeFileSync(outFile, sql.join('\n') + '\n');

console.log(`Wrote ${outFile}`);
console.log(`  ${parsed.length} pages, ${assets.size} images${force ? ', --force' : ''}`);
if (unreadable.length)
	console.log(`  Images named in pages but missing from assets/: ${unreadable.join(', ')}`);
if (big.length)
	console.log(`  Over 90 KB as one statement (D1 may refuse; shorten or split): ${big.join(', ')}`);
if (flags.length) {
	console.log(`  check: flags (${flags.length}):`);
	for (const f of flags) console.log(`    - ${f}`);
}
console.log(`Run: npx wrangler d1 execute <database> --remote --file ${outFile}`);
console.log(
	'Then check: SELECT id, size, length(bytes) FROM wiki_assets WHERE size != length(bytes)  (expect no rows)'
);
