// Put the approved photos from static/photos into the media library (R2 + D1), keeping their
// alt text from src/lib/content/photos.ts and Jess's release (approved 2026-11-21, releases in
// hand). The id is the photo's stem, so the code fallback and the library name the same picture.
// Safe to run twice: rows are INSERT OR IGNORE (a picture already in the library keeps any
// edits), files are simply put again.
//
//   node scripts/media-import.mjs            # local D1 and R2 (wrangler dev)
//   node scripts/media-import.mjs --remote   # the live library
//
// Needs Node 23.6+ (reads photos.ts directly).
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { photos } from '../src/lib/content/photos.ts';
import { imageSize } from '../src/lib/editor/image-size.ts';
import { stripLocation } from '../src/lib/server/strip-location.ts';

const where = process.argv.includes('--remote') ? '--remote' : '--local';
const BUCKET = 'crestview-media-hub-media';
const DB = 'crestview-media-hub';
const RELEASE = { by: 'Jess', at: '2026-11-21T17:00:00.000Z' };
const now = new Date().toISOString();
const wrangler = (args) =>
	execFileSync('npx', ['wrangler', ...args], { stdio: ['ignore', 'pipe', 'inherit'], shell: true });
const q = (s) => `'${String(s).replace(/'/g, "''")}'`;

const sql = [];
for (const p of Object.values(photos)) {
	const sizes = [1200, 2400];
	let dims = null;
	let bytes = 0;
	for (const w of sizes) {
		const file = `static/photos/${p.stem}-${w}.jpg`;
		// Location never reaches the library (strip-location.ts).
		const buf = stripLocation('image/jpeg', new Uint8Array(readFileSync(file))).bytes;
		bytes += buf.length;
		dims = imageSize('image/jpeg', buf);
		const tmp = join(tmpdir(), `cv-strip-${process.pid}-${p.stem}-${w}.jpg`);
		writeFileSync(tmp, buf);
		wrangler([
			'r2',
			'object',
			'put',
			`${BUCKET}/media/${p.stem}/${w}.jpg`,
			'--file',
			tmp,
			'--content-type',
			'image/jpeg',
			where
		]);
		rmSync(tmp, { force: true });
		console.log(`put ${p.stem} ${w}`);
	}
	if (!dims) throw new Error(`Could not read the size of ${p.stem}`);
	const fields = {
		alt: p.alt,
		caption: '',
		credit: '',
		focalX: 0.5,
		focalY: 0.5,
		crop: null,
		releaseOnFile: true,
		releaseBy: RELEASE.by
	};
	sql.push(
		`INSERT OR IGNORE INTO media (id, name, alt, mime, width, height, sizes, bytes, release_on_file, release_by, release_at, created_at, created_by, updated_at, updated_by)
		 VALUES (${q(p.stem)}, ${q(`${p.stem}.jpg`)}, ${q(p.alt)}, 'image/jpeg', ${dims.width}, ${dims.height}, '[1200,2400]', ${bytes}, 1, ${q(RELEASE.by)}, ${q(RELEASE.at)}, ${q(now)}, 'Import', ${q(now)}, 'Import');`,
		`INSERT INTO media_revisions (media_id, action, data, edited_by, edited_at)
		 SELECT ${q(p.stem)}, 'create', ${q(JSON.stringify(fields))}, 'Import', ${q(now)}
		 WHERE NOT EXISTS (SELECT 1 FROM media_revisions WHERE media_id = ${q(p.stem)});`
	);
}
const file = join(tmpdir(), `media-import-${Date.now()}.sql`);
writeFileSync(file, sql.join('\n'));
try {
	wrangler(['d1', 'execute', DB, where, '--file', file, '--yes']);
} finally {
	rmSync(file, { force: true });
}
console.log(`Imported ${Object.keys(photos).length} photos (${where.slice(2)}).`);
