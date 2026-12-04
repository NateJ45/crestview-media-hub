// Put the Creative team's pictures and clips into the media library (R2 + D1) from a manifest
// kept OUTSIDE the repo (real photos and footage never go in git). The manifest is a JSON list
// of { id, kind: 'photo' | 'video', files, width, height, bytes, alt }: photos carry
// files { "1200", "2400" } (JPEG), videos files { mp4, poster } (H.264 MP4 and a JPEG still).
// Release: Jess, approved 2026-11-23. Safe to run twice: rows are INSERT OR IGNORE (an item
// already in the library keeps any edits), files are simply put again. Photos are stored the
// way the browser uploader stores them (media/<id>/<width>.jpg); videos the way the library
// stores a video (media/<id>/video.mp4, poster 'own' at media/<id>/poster.jpg, migration 0031).
//
//   node scripts/creative-media-import.mjs <manifest.json>            # local D1 and R2 (wrangler dev)
//   node scripts/creative-media-import.mjs <manifest.json> --remote   # the live library
//   ... --release-by Nathan --release-at 2026-12-03                   # a batch with its own approver
//
// Needs Node 23.6+ (reads the TypeScript size readers directly). Run it locally first.
import { execFileSync } from 'node:child_process';
import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { imageSize } from '../src/lib/editor/image-size.ts';
import { isH264, looksLikeMp4, mp4Info } from '../src/lib/server/media-video.ts';
import { stripLocation } from '../src/lib/server/strip-location.ts';

const manifestPath = process.argv[2];
if (!manifestPath || manifestPath.startsWith('--')) {
	console.error('Usage: node scripts/creative-media-import.mjs <manifest.json> [--remote]');
	process.exit(1);
}
const where = process.argv.includes('--remote') ? '--remote' : '--local';
const BUCKET = 'crestview-media-hub-media';
const DB = 'crestview-media-hub';
// Who said the releases are in hand, and when. The first Creative batch was Jess's; a later
// batch names its own approver: --release-by Nathan --release-at 2026-12-03
const flag = (name) => {
	const i = process.argv.indexOf(name);
	return i > 0 ? process.argv[i + 1] : undefined;
};
const releaseAt = flag('--release-at');
if (releaseAt && !/^\d{4}-\d{2}-\d{2}$/.test(releaseAt))
	throw new Error('--release-at should be a date like 2026-12-03.');
const RELEASE = {
	by: flag('--release-by') ?? 'Jess',
	at: `${releaseAt ?? '2026-11-23'}T12:00:00.000Z`
};
const now = new Date().toISOString();
// Paths on G: have spaces and the shell joins arguments, so quote any that need it.
const quote = (a) => (/[\s"]/.test(a) ? `"${a.replace(/"/g, '\\"')}"` : a);
const wrangler = (args) =>
	execFileSync('npx', ['wrangler', ...args.map(quote)], {
		stdio: ['ignore', 'pipe', 'inherit'],
		shell: true
	});
const q = (s) => `'${String(s).replace(/'/g, "''")}'`;
// Location never reaches the library (strip-location.ts): each file goes up without its GPS.
const put = (key, file, type) => {
	const tmp = join(tmpdir(), `cv-strip-${process.pid}-${key.replace(/[^a-z0-9.]+/gi, '-')}`);
	writeFileSync(tmp, stripLocation(type, new Uint8Array(readFileSync(file))).bytes);
	try {
		putFile(key, tmp, type);
	} finally {
		rmSync(tmp, { force: true });
	}
};
const putFile = (key, file, type) =>
	wrangler([
		'r2',
		'object',
		'put',
		`${BUCKET}/${key}`,
		'--file',
		file,
		'--content-type',
		type,
		where
	]);

const items = JSON.parse(readFileSync(manifestPath, 'utf8'));
if (!Array.isArray(items)) throw new Error('The manifest should be a list.');

const insertRow = (m, mime, dims, sizes, bytes, extra) =>
	`INSERT OR IGNORE INTO media (id, name, alt, mime, width, height, sizes, bytes, ${extra.cols}release_on_file, release_by, release_at, created_at, created_by, updated_at, updated_by)
	 VALUES (${q(m.id)}, ${q(m.name)}, ${q(m.alt)}, ${q(mime)}, ${dims.width}, ${dims.height}, ${q(sizes)}, ${bytes}, ${extra.vals}1, ${q(RELEASE.by)}, ${q(RELEASE.at)}, ${q(now)}, 'Import', ${q(now)}, 'Import');`;
const revision = (m) =>
	`INSERT INTO media_revisions (media_id, action, data, edited_by, edited_at)
	 SELECT ${q(m.id)}, 'create', ${q(
			JSON.stringify({
				alt: m.alt,
				caption: '',
				credit: '',
				focalX: 0.5,
				focalY: 0.5,
				crop: null,
				releaseOnFile: true,
				releaseBy: RELEASE.by
			})
		)}, 'Import', ${q(now)}
	 WHERE NOT EXISTS (SELECT 1 FROM media_revisions WHERE media_id = ${q(m.id)});`;

const sql = [];
let photos = 0;
let videos = 0;
for (const m of items) {
	if (!m || !/^[a-z0-9][a-z0-9-]*$/.test(m.id ?? '')) throw new Error(`Bad id: ${m?.id}`);
	if (!m.alt) throw new Error(`${m.id} has no alt text.`);
	if (m.kind === 'video') {
		const mp4 = readFileSync(m.files.mp4);
		if (!looksLikeMp4(mp4)) throw new Error(`${m.id}: not an MP4.`);
		const info = mp4Info(mp4);
		if (!info || !isH264(info.codec)) throw new Error(`${m.id}: the video should be H.264.`);
		if (mp4.length > 20_000_000) throw new Error(`${m.id}: over the library's 20 MB limit.`);
		const poster = readFileSync(m.files.poster);
		if (!imageSize('image/jpeg', new Uint8Array(poster)))
			throw new Error(`${m.id}: the poster should be a JPEG.`);
		put(`media/${m.id}/video.mp4`, m.files.mp4, 'video/mp4');
		put(`media/${m.id}/poster.jpg`, m.files.poster, 'image/jpeg');
		console.log(`put ${m.id} (video + poster)`);
		sql.push(
			insertRow({ ...m, name: `${m.id}.mp4` }, 'video/mp4', info, '[]', mp4.length, {
				cols: 'duration, poster, ',
				vals: `${info.duration}, 'own', `
			}),
			revision(m)
		);
		videos++;
	} else {
		let dims = null;
		let bytes = 0;
		for (const w of [1200, 2400]) {
			const file = m.files[String(w)];
			const buf = readFileSync(file);
			bytes += buf.length;
			dims = imageSize('image/jpeg', new Uint8Array(buf));
			put(`media/${m.id}/${w}.jpg`, file, 'image/jpeg');
			console.log(`put ${m.id} ${w}`);
		}
		if (!dims) throw new Error(`Could not read the size of ${m.id}`);
		sql.push(
			insertRow({ ...m, name: `${m.id}.jpg` }, 'image/jpeg', dims, '[1200,2400]', bytes, {
				cols: '',
				vals: ''
			}),
			revision(m)
		);
		photos++;
	}
}
const file = join(tmpdir(), `creative-media-import-${Date.now()}.sql`);
writeFileSync(file, sql.join('\n'));
try {
	wrangler(['d1', 'execute', DB, where, '--file', file, '--yes']);
} finally {
	rmSync(file, { force: true });
}
console.log(`Imported ${photos} photos and ${videos} videos (${where.slice(2)}).`);
