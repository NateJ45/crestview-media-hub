// Fill in width and height for guide pictures stored before migrations/0011 (or any row
// still without them). Reads the first bytes of each picture from D1, works out its size
// with src/lib/editor/image-size.ts and writes ONE SQL file of UPDATEs; it changes nothing
// itself. Back up D1 first (docs/REFERENCE.md "Guides").
//
//   node scripts/wiki-asset-sizes.mjs <out.sql> [--local]
//   npx wrangler d1 execute crestview-media-hub --remote --file <out.sql>
//
// Prints counts and ids only.
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { imageSize } from '../src/lib/editor/image-size.ts';

const args = process.argv.slice(2);
const where = args.includes('--local') ? '--local' : '--remote';
const [outFile] = args.filter((a) => !a.startsWith('--'));
if (!outFile) {
	console.error('Usage: node scripts/wiki-asset-sizes.mjs <out.sql> [--local]');
	process.exit(1);
}

const query =
	'SELECT id, mime, hex(substr(bytes, 1, 131072)) AS head FROM wiki_assets WHERE width IS NULL';
const win = process.platform === 'win32';
const out = execFileSync(
	'npx',
	// On Windows npx runs through a shell, which would split the query at its spaces.
	[
		'wrangler',
		'd1',
		'execute',
		'crestview-media-hub',
		where,
		'--json',
		'--command',
		win ? `"${query}"` : query
	],
	{ encoding: 'utf8', maxBuffer: 256 * 1024 * 1024, shell: win }
);
const rows = JSON.parse(out.slice(out.indexOf('[')))[0].results;

const sql = [];
const unknown = [];
for (const r of rows) {
	const size = imageSize(r.mime, Uint8Array.from(Buffer.from(r.head, 'hex')));
	if (!size) {
		unknown.push(r.id);
		continue;
	}
	sql.push(
		`UPDATE wiki_assets SET width = ${size.width}, height = ${size.height} WHERE id = '${String(r.id).replace(/'/g, "''")}' AND width IS NULL;`
	);
}
writeFileSync(outFile, sql.join('\n') + '\n');
console.log(
	`${rows.length} pictures without a size; ${sql.length} worked out, ${unknown.length} not readable.`
);
if (unknown.length) console.log(`Not readable: ${unknown.join(', ')}`);
console.log(`Run: npx wrangler d1 execute crestview-media-hub ${where} --file ${outFile}`);
