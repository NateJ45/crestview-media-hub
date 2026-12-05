// Put a folder of documents into the document library from a manifest kept OUTSIDE the repo
// (real documents never go in git). docs/REFERENCE.md "Document library" has the manifest's shape.
//
//   node scripts/library-import.mjs <manifest.json>                  # dry run: checks, writes nothing
//   node scripts/library-import.mjs <manifest.json> --local          # local D1 and R2 (wrangler dev)
//   node scripts/library-import.mjs <manifest.json> --remote         # the live library
//   ... --gear <gear-register.json>   # also add any of these gear items that are not there yet
//
// Paths in the manifest are relative to its folder. Safe to run again: an entry whose key is
// already in the library is left exactly as it is. Apply the migrations first
// (`npx wrangler d1 migrations apply crestview-media-hub --local`). Needs Node 23.6+.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire, registerHooks } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

// The hub's TypeScript imports each other as './docx' and '#lib/x.js': point Node at the .ts.
registerHooks({
	resolve(specifier, context, next) {
		const from = specifier.startsWith('#lib/')
			? pathToFileURL(join(ROOT, 'src/lib', specifier.slice(5))).href
			: specifier.startsWith('.') && context.parentURL?.startsWith('file:')
				? new URL(specifier, context.parentURL).href
				: null;
		if (from) {
			for (const url of [from.replace(/\.js$/, '.ts'), `${from}.ts`])
				if (url.endsWith('.ts') && existsSync(fileURLToPath(url)))
					return { url, shortCircuit: true };
		}
		return next(specifier, context);
	}
});

const { planImport, planSql } = await import('./library-import-lib.mjs');
const { readUpload } = await import('../src/lib/server/library-files.ts');

const DB = 'crestview-media-hub';
const BUCKET = 'crestview-media-hub-media';

const args = process.argv.slice(2);
const flag = (name) => args.includes(name);
const gearAt = args.indexOf('--gear');
const gearFile = gearAt >= 0 ? args[gearAt + 1] : null;
const manifestPath = args.find((a, i) => !a.startsWith('--') && (gearAt < 0 || i !== gearAt + 1));
const where = flag('--remote') ? '--remote' : flag('--local') ? '--local' : null;

if (!manifestPath || (flag('--remote') && flag('--local'))) {
	console.error(
		'Usage: node scripts/library-import.mjs <manifest.json> [--local | --remote] [--gear <register.json>]'
	);
	process.exit(1);
}

// Found the way Node finds it, so a worktree that shares node_modules works too.
const WRANGLER = join(
	dirname(createRequire(import.meta.url).resolve('wrangler/package.json')),
	'bin/wrangler.js'
);
const wrangler = (list) => {
	try {
		return execFileSync(process.execPath, [WRANGLER, ...list], {
			cwd: ROOT,
			stdio: ['ignore', 'pipe', 'pipe'],
			maxBuffer: 50_000_000
		}).toString();
	} catch (e) {
		console.error(`wrangler ${list.slice(0, 4).join(' ')} failed:`);
		console.error(String(e.stderr || e.stdout || e.message).slice(-2000));
		process.exit(1);
	}
};
const query = (sql) => {
	const out = wrangler(['d1', 'execute', DB, where, '--json', '--command', sql]);
	return JSON.parse(out.slice(out.indexOf('[')))[0].results;
};

const folder = dirname(resolve(manifestPath));
const readJson = (path) => JSON.parse(readFileSync(path, 'utf8').replace(/^﻿/, ''));
const manifest = readJson(manifestPath);
const register = gearFile ? readJson(gearFile) : [];

// A dry run touches no database: gear names are checked against the register alone.
const gear = where ? query('SELECT id, name FROM gear WHERE archived_at IS NULL') : [];
const existing = new Set(
	where
		? query('SELECT import_key FROM library_items WHERE import_key IS NOT NULL').map(
				(r) => r.import_key
			)
		: []
);

const plan = await planImport({
	manifest,
	readFile: async (path) => {
		const full = join(folder, path);
		return existsSync(full) ? new Uint8Array(readFileSync(full)) : null;
	},
	readUpload: (bytes, name) => readUpload(new File([bytes], name)),
	gear,
	register,
	existing
});

for (const w of plan.warnings) console.log(`warning  ${w}`);
for (const p of plan.problems) console.log(`PROBLEM  ${p}`);
for (const i of plan.items) {
	const words = i.bodyFrom ? `${i.bodyFrom} text, ${i.body.length} characters` : 'no text';
	console.log(
		`add      ${i.key}: ${i.kind}, ${i.status}${i.file ? `, ${i.file.name} (${Math.round(i.file.size / 1000)} KB)` : ''}, ${words}`
	);
}
console.log(
	`\n${plan.items.length} to add, ${plan.skipped.length} already there, ${plan.gearToAdd.length} gear items to add, ${plan.problems.length} problems.`
);

if (plan.problems.length) {
	console.error('Nothing was written. Fix the manifest and run it again.');
	process.exit(1);
}
if (!where) {
	console.log('Dry run: nothing was written. Add --local or --remote to import.');
	process.exit(0);
}

// Files first, so a row never points at a file that is not there.
for (const i of plan.items) {
	if (!i.file) continue;
	wrangler([
		'r2',
		'object',
		'put',
		`${BUCKET}/${i.file.key}`,
		'--file',
		join(folder, i.file.path),
		'--content-type',
		i.file.type,
		where
	]);
	console.log(`file     ${i.key}`);
}
const sql = planSql(plan);
if (sql.length) {
	const file = join(tmpdir(), `library-import-${Date.now()}.sql`);
	writeFileSync(file, sql.join('\n'));
	try {
		wrangler(['d1', 'execute', DB, where, '--file', file, '--yes']);
	} finally {
		rmSync(file, { force: true });
	}
}
console.log(`Imported ${plan.items.length} documents (${where.slice(2)}).`);
