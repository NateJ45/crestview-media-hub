// Import the public-domain faith texts into D1 `documents` (kind `faith`).
//
//   node scripts/faith-import.mjs <sourcesDir> <out.sql> [--force]
//
// <sourcesDir> is kept OUTSIDE the repo: ../crestview-church/Media/faith-sources/. It holds up to
// twelve JSON files (names and shapes in faith-import-lib.mjs and src/lib/faith/texts.ts):
// spurgeon-morning, spurgeon-evening, mcheyne, westminster-shorter-catechism, heidelberg (Schaff),
// creeds, bcp-collects, matthew-henry-prayer, bcp-office, bcp-devotions, bcp-psalter and
// bcp-lectionary. Missing files are skipped, so the hub grows as texts arrive. Only public-domain
// sources go in (Spurgeon, M'Cheyne, Matthew Henry, the Westminster and Heidelberg texts, the 1979
// BCP); never a Bible translation (Scripture is the NIV through API.Bible) and never ECO's or
// EPC's own documents or the PC(USA) Book of Common Worship. Writing the SQL touches no database;
// run it with `npx wrangler d1 execute <database> --remote --file <out.sql>`. Rows are upserted
// and only overwrite a row last edited by Import (unless --force). Prints counts, never the text.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { bumpSql } from './data-version-lib.mjs';
import { SOURCE_FILES, buildDocs, docSql } from './faith-import-lib.mjs';

const args = process.argv.slice(2);
const force = args.includes('--force');
const [dir, outFile] = args.filter((a) => !a.startsWith('--'));
if (!dir || !outFile) {
	console.error('Usage: node scripts/faith-import.mjs <sourcesDir> <out.sql> [--force]');
	process.exit(2);
}

const src = {};
const found = [];
for (const name of SOURCE_FILES) {
	const path = join(dir, name);
	if (!existsSync(path)) continue;
	try {
		src[name] = JSON.parse(readFileSync(path, 'utf8'));
		found.push(name);
	} catch (e) {
		console.error(`${name}: not valid JSON (${e.message})`);
		process.exit(1);
	}
}
if (!found.length) {
	console.error(`No source files found in ${dir}. Expected any of: ${SOURCE_FILES.join(', ')}`);
	process.exit(1);
}

const { docs, problems } = buildDocs(src);
if (problems.length) {
	console.error('Problems (nothing written):');
	for (const p of problems) console.error(`  - ${p}`);
	process.exit(1);
}
const now = new Date().toISOString();
const sql = docs.flatMap((d) => docSql(d, now, force));
sql.push(...bumpSql('documents'));
writeFileSync(outFile, sql.join('\n') + '\n');
console.log(`Wrote ${outFile}`);
console.log(`  ${found.length} source files, ${docs.length} documents${force ? ', --force' : ''}`);
console.log(`Run: npx wrangler d1 execute <database> --remote --file ${outFile}`);
