// Give pictures already in the media library their small WebP copies (480 and 800 px wide,
// docs/REFERENCE.md "Media library"), the same ones the browser now makes at upload. One-off,
// and safe to run again: it only adds files at media/<id>/<width>.webp and fills `small` for
// rows that have none. It never changes a JPEG, an edit, a release or `updated_at`. A video with
// its own poster (poster.jpg) gets copies of that poster the same way (2026-12-11), at the same
// keys, as the upload page now makes them; a video whose poster is a library picture needs none.
//
//   node scripts/media-small.mjs                     # local D1 and R2 (wrangler dev)
//   node scripts/media-small.mjs --remote --dry-run  # the live library: what it would do
//   node scripts/media-small.mjs --remote            # the live library
//
// Before any write it saves every row's id and `small` to the backups folder beside the repo
// (`clients/_backups/`): putting `small` back to '[]' undoes it (the extra files do no harm).
// The resizing runs in Chromium (Playwright) with the same canvas code as the upload page, so
// no new dependency. Every copy loses its location first (strip-location.ts), and a copy
// that still carries EXIF is refused. Needs Node 23.6+ (reads .ts files directly).
import { execFileSync, execSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { imageSize } from '../src/lib/editor/image-size.ts';
import { hasLocation, stripLocation } from '../src/lib/server/strip-location.ts';

const remote = process.argv.includes('--remote');
const dry = process.argv.includes('--dry-run');
const where = remote ? '--remote' : '--local';
const BUCKET = 'crestview-media-hub-media';
const DB = 'crestview-media-hub';
/** MEDIA_LIMITS.small in src/lib/server/media.ts. */
const SMALL = [480, 800];
const QUALITY = 0.8;

const wrangler = (args, opts = {}) =>
	execFileSync('npx', ['wrangler', ...args], {
		stdio: ['ignore', 'pipe', 'inherit'],
		shell: true,
		maxBuffer: 64 * 1024 * 1024,
		...opts
	});
const query = (sql) =>
	JSON.parse(wrangler(['d1', 'execute', DB, where, '--json', '--command', JSON.stringify(sql)]))[0]
		.results;
const q = (s) => `'${String(s).replace(/'/g, "''")}'`;

function playwright() {
	try {
		return createRequire(import.meta.url)('playwright');
	} catch {
		const root = execSync('npm root -g', { encoding: 'utf8' }).trim();
		return createRequire(join(root, 'x.js'))('playwright');
	}
}

/** `clients/_backups/` beside the main checkout (worktrees included). */
function backupDir() {
	const common = execSync('git rev-parse --path-format=absolute --git-common-dir', {
		encoding: 'utf8'
	}).trim();
	return resolve(dirname(common), '..', '_backups');
}

const rows = query(`SELECT id, mime, poster, sizes, small FROM media ORDER BY id`).map((r) => ({
	id: r.id,
	video: r.mime === 'video/mp4',
	ownPoster: r.mime === 'video/mp4' && r.poster === 'own',
	sizes: JSON.parse(r.sizes || '[]'),
	small: JSON.parse(r.small || '[]')
}));
// The JPEG each copy is made from: a picture's first web size, a video's own poster.
const source = (r) => (r.video ? 'poster.jpg' : `${Math.min(...r.sizes)}.jpg`);
const todo = rows.filter((r) => !r.small.length && (r.video ? r.ownPoster : r.sizes.length));
console.log(
	`${rows.length} pictures and videos, ${todo.length} without small copies (${where.slice(2)}).`
);
if (!todo.length || dry) {
	for (const r of todo) console.log(`  would do ${r.id} from ${source(r)}`);
	process.exit(0);
}

// The backup, before anything is written.
const dir = backupDir();
mkdirSync(dir, { recursive: true });
const backup = join(
	dir,
	`media-small-${where.slice(2)}-${new Date().toISOString().replace(/[:.]/g, '-')}.json`
);
writeFileSync(backup, JSON.stringify(rows, null, '\t'));
console.log(`Backup: ${backup}`);

const { chromium } = playwright();
const browser = await chromium.launch();
const page = await browser.newPage();
const work = join(tmpdir(), `media-small-${process.pid}`);
mkdirSync(work, { recursive: true });
const sql = [];
let before = 0;
let after = 0;
try {
	for (const r of todo) {
		const src = join(work, `${r.id}-${source(r)}`);
		wrangler(['r2', 'object', 'get', `${BUCKET}/media/${r.id}/${source(r)}`, '--file', src, where]);
		const jpeg = readFileSync(src);
		// Only copies narrower than the JPEG they come from (a poster's own width).
		const from = r.video
			? (imageSize('image/jpeg', new Uint8Array(jpeg))?.width ?? 0)
			: Math.min(...r.sizes);
		const widths = SMALL.filter((w) => w < from);
		// The upload page's own steps (src/lib/media-upload.ts shrink): canvas, high smoothing, WebP.
		const made = await page.evaluate(
			async ({ b64, widths, quality }) => {
				const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
				const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/jpeg' }));
				const out = [];
				for (const w of widths) {
					const h = Math.round((bitmap.height * w) / bitmap.width);
					const canvas = document.createElement('canvas');
					canvas.width = w;
					canvas.height = h;
					const ctx = canvas.getContext('2d');
					ctx.imageSmoothingQuality = 'high';
					ctx.drawImage(bitmap, 0, 0, w, h);
					const blob = await new Promise((ok) => canvas.toBlob(ok, 'image/webp', quality));
					const buf = new Uint8Array(await blob.arrayBuffer());
					let s = '';
					for (let i = 0; i < buf.length; i += 0x8000)
						s += String.fromCharCode(...buf.subarray(i, i + 0x8000));
					out.push({ w, type: blob.type, b64: btoa(s) });
				}
				bitmap.close();
				return out;
			},
			{ b64: jpeg.toString('base64'), widths, quality: QUALITY }
		);
		const done = [];
		for (const m of made) {
			if (m.type !== 'image/webp') throw new Error(`${r.id}: Chromium made ${m.type}`);
			// Location never reaches the library (strip-location.ts), and nothing with EXIF goes in.
			const bytes = stripLocation('image/webp', new Uint8Array(Buffer.from(m.b64, 'base64'))).bytes;
			if (hasLocation('image/webp', bytes)) throw new Error(`${r.id}: copy still has a location`);
			const d = imageSize('image/webp', bytes);
			if (!d || d.width !== m.w) throw new Error(`${r.id}: ${m.w} came out ${d?.width}`);
			const file = join(work, `${r.id}-${m.w}.webp`);
			writeFileSync(file, bytes);
			wrangler([
				'r2',
				'object',
				'put',
				`${BUCKET}/media/${r.id}/${m.w}.webp`,
				'--file',
				file,
				'--content-type',
				'image/webp',
				where
			]);
			done.push(m.w);
			if (m.w === 800) after += bytes.length;
		}
		before += jpeg.length;
		if (done.length)
			sql.push(
				`UPDATE media SET small = ${q(JSON.stringify(done))} WHERE id = ${q(r.id)} AND small = '[]';`
			);
		console.log(
			`${r.id}: ${source(r)} ${Math.round(jpeg.length / 1024)} KB -> ${done.join(', ') || 'none'}`
		);
	}
} finally {
	await browser.close();
	if (sql.length) {
		const file = join(work, 'small.sql');
		writeFileSync(file, sql.join('\n'));
		wrangler(['d1', 'execute', DB, where, '--file', file, '--yes']);
	}
	rmSync(work, { recursive: true, force: true });
}
console.log(
	`Done: ${sql.length} pictures and posters. Their source JPEGs ${Math.round(before / 1024)} KB, the 800 px WebPs ${Math.round(after / 1024)} KB.`
);
