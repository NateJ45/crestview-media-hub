// Put the sound desk's 3D model into R2 `MEDIA` for the trainer's "Rotate in 3D" view
// (/my/learn/desk), beside the pictures of the same render set: desk/<version>/3d/model.glb.gz
// (gzipped here; the browser unpacks it) and desk/<version>/3d/model.json (the sidecar).
// The model stays OUTSIDE the repo (docs/REFERENCE.md "Sound desk trainer"); nothing here goes in git.
//
//   node scripts/desk3d-import.mjs <folder> --version v5                    # dry run: checks only
//   node scripts/desk3d-import.mjs <folder> --version v5 --local            # local R2 (wrangler dev)
//   node scripts/desk3d-import.mjs <folder> --version v5 --remote --yes-remote   # live: Nathan's say-so only
//
// <folder> holds x32-<version>.glb and x32-<version>-3d.json (made by v5_web_export.py beside
// the Blender file); --model and --sidecar name others inside it. Needs Node 23.6+.
import { execFileSync } from 'node:child_process';
import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { gzipSync } from 'node:zlib';
import { parseDesk3dArgs, planDesk3dImport } from './desk3d-import-lib.mjs';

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
const { DESK_IDS } = await import('../src/lib/content/desk-controls.ts');
const { parseDesk3d } = await import('../src/lib/desk3d.ts');

const BUCKET = 'crestview-media-hub-media';
const args = parseDesk3dArgs(process.argv.slice(2));
if (args.errors.length) {
	for (const e of args.errors) console.error(e);
	console.error(
		'Usage: node scripts/desk3d-import.mjs <folder> --version v5 [--model x32-v5.glb] [--sidecar x32-v5-3d.json] [--local | --remote --yes-remote]'
	);
	process.exit(1);
}

const folder = resolve(args.folder);
const modelFile = join(folder, args.model ?? `x32-${args.version}.glb`);
const sidecarFile = join(folder, args.sidecar ?? `x32-${args.version}-3d.json`);
const glb = new Uint8Array(readFileSync(modelFile));
const sidecar = JSON.parse(readFileSync(sidecarFile, 'utf8'));
const gz = gzipSync(glb, { level: 9 });

const plan = planDesk3dImport({
	glb,
	gzipped: gz.length,
	sidecar,
	parse: parseDesk3d,
	neededIds: DESK_IDS
});
if (plan.errors.length) {
	for (const e of plan.errors) console.error(e);
	process.exit(1);
}
const mb = (n) => `${(n / 1e6).toFixed(2)} MB`;
console.log(
	`${args.version}: ${plan.nodes} nodes, ${plan.controls} controls, views ${plan.cameras.join(', ')}; model ${mb(glb.length)}, ${mb(gz.length)} gzipped.`
);
if (args.mode === 'dry') {
	console.log('Dry run: nothing was written. Add --local to import into local R2.');
	process.exit(0);
}

const where = `--${args.mode}`;
// Paths on G: have spaces and the shell joins arguments, so quote any that need it.
const quote = (a) => (/[\s"]/.test(a) ? `"${a.replace(/"/g, '\\"')}"` : a);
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
// One retry: a local wrangler put now and then fails on its first go (seen 2026-11-30).
const put = (key, file, type) => {
	try {
		putOnce(key, file, type);
	} catch {
		putOnce(key, file, type);
	}
};
const stamp = Date.now();
const gzFile = join(tmpdir(), `desk3d-import-${stamp}.glb.gz`);
const jsonFile = join(tmpdir(), `desk3d-import-${stamp}.json`);
writeFileSync(gzFile, gz);
writeFileSync(jsonFile, JSON.stringify(sidecar));
try {
	// The model first, the sidecar last: the viewer reads the sidecar to know a model is there.
	put(`desk/${args.version}/3d/model.glb.gz`, gzFile, 'application/gzip');
	console.log(`put desk/${args.version}/3d/model.glb.gz`);
	put(`desk/${args.version}/3d/model.json`, jsonFile, 'application/json');
	console.log(`put desk/${args.version}/3d/model.json`);
} finally {
	rmSync(gzFile, { force: true });
	rmSync(jsonFile, { force: true });
}
console.log(`The trainer's 3D view now has the ${args.version} model (${args.mode}).`);
