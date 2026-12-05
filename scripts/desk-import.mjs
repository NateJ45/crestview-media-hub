// Put a set of sound desk renders into R2 `MEDIA` for the trainer (/my/learn/desk), as ONE
// versioned unit: desk/<version>/<view>.webp, desk/<version>/controls.json and set.json, then
// desk/current.json points at the new version (moved last, so a half import never shows).
// The renders stay OUTSIDE the repo (docs/REFERENCE.md "Sound desk trainer"); nothing here goes in git.
//
//   node scripts/desk-import.mjs <folder> --version v1                     # dry run: checks only
//   node scripts/desk-import.mjs <folder> --version v1 --local             # local R2 (wrangler dev)
//   node scripts/desk-import.mjs <folder> --version v2 --images web-v2 --controls controls-v2.json --local
//   node scripts/desk-import.mjs <folder> --version v1 --remote --yes-remote   # live: Nathan's say-so only
//
// <folder> holds controls.json and a web/ folder of 1600px WebP views (operator-seat.webp,
// top-down.webp..., with optional -light and -booth twins from the same camera); --images and --controls name others inside it. Needs Node 23.6+.
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseDeskArgs, planDeskImport } from './desk-import-lib.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
// The hub's TypeScript imports each other as '#lib/x.js': point Node at the .ts.
registerHooks({
	resolve(specifier, context, next) {
		if (specifier.startsWith('#lib/')) {
			const url = pathToFileURL(join(ROOT, 'src/lib', specifier.slice(5))).href.replace(
				/\.js$/,
				'.ts'
			);
			return { url, shortCircuit: true };
		}
		return next(specifier, context);
	}
});
const { DESK_IDS, DESK_VIEWS } = await import('../src/lib/content/desk-controls.ts');

const BUCKET = 'crestview-media-hub-media';
const args = parseDeskArgs(process.argv.slice(2));
if (args.errors.length) {
	for (const e of args.errors) console.error(e);
	console.error(
		'Usage: node scripts/desk-import.mjs <folder> --version v1 [--images web] [--controls controls.json] [--local | --remote --yes-remote]'
	);
	process.exit(1);
}

const folder = resolve(args.folder);
const imagesDir = join(folder, args.images ?? (existsSync(join(folder, 'web')) ? 'web' : '.'));
const controlsFile = join(folder, args.controls ?? 'controls.json');
const controls = JSON.parse(readFileSync(controlsFile, 'utf8'));
const files = readdirSync(imagesDir)
	.filter((n) => n.endsWith('.webp'))
	.map((name) => ({ name, bytes: new Uint8Array(readFileSync(join(imagesDir, name))) }));

const plan = planDeskImport({
	files,
	controls,
	knownViews: DESK_VIEWS.map((v) => v.id),
	neededIds: DESK_IDS
});
if (plan.errors.length) {
	for (const e of plan.errors) console.error(e);
	process.exit(1);
}
console.log(
	`${args.version}: ${plan.views.map((v) => v.view).join(', ')}; light twins ${plan.variants.light.length}, booth twins ${plan.variants.booth.length}; and the control map.`
);
if (args.mode === 'dry') {
	console.log('Dry run: nothing was written. Add --local to import into local R2.');
	process.exit(0);
}

const where = `--${args.mode}`;
// Paths on G: have spaces and the shell joins arguments, so quote any that need it.
const quote = (a) => (/[\s"]/.test(a) ? `"${a.replace(/"/g, '\\"')}"` : a);
// One retry: a local wrangler put now and then fails on its first go (seen 2026-11-30).
const putOnce = (key, file, type) =>
	execFileSync(
		'npx',
		[
			'wrangler',
			'r2',
			'object',
			'put',
			`${BUCKET}/${key}`,
			'--file',
			file,
			'--content-type',
			type,
			where
		].map(quote),
		{ stdio: ['ignore', 'pipe', 'inherit'], shell: true }
	);
const put = (key, file, type) => {
	try {
		putOnce(key, file, type);
	} catch {
		putOnce(key, file, type);
	}
};
const tmp = (name, value) => {
	const file = join(tmpdir(), `desk-import-${Date.now()}-${name}`);
	writeFileSync(file, JSON.stringify(value));
	return file;
};

const prefix = `desk/${args.version}`;
for (const v of [...plan.views, ...plan.twins]) {
	const key = `${prefix}/${v.view}${v.variant === 'dark' ? '' : `-${v.variant}`}.webp`;
	put(key, join(imagesDir, v.name), 'image/webp');
	console.log(`put ${key}`);
}
const temps = [
	[`${prefix}/controls.json`, tmp('controls.json', controls)],
	[
		`${prefix}/set.json`,
		tmp('set.json', {
			version: args.version,
			views: plan.views.map((v) => v.view),
			variants: plan.variants,
			importedAt: new Date().toISOString()
		})
	],
	['desk/current.json', tmp('current.json', { version: args.version })]
];
try {
	for (const [key, file] of temps) {
		put(key, file, 'application/json');
		console.log(`put ${key}`);
	}
} finally {
	for (const [, file] of temps) rmSync(file, { force: true });
}
console.log(`The trainer now shows ${args.version} (${args.mode}).`);
