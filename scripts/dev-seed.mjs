// Local dev only: fills the LOCAL D1 and local R2 with one placeholder item of each content
// kind, so pages are judged filled, not empty (docs/UI-AUDIT.md pass 8).
//
//   node scripts/dev-seed.mjs            (npm run dev:seed)
//
// Writes only through `wrangler ... --local`: there is no remote mode, and the script refuses
// --remote (or any other flag). Insert-only and idempotent: fixed ids, ON CONFLICT DO NOTHING,
// so a re-run adds nothing and never overwrites a row a person edited. Placeholder text and
// names only (Sam, Pat, Jordan). Adds: two guides, a course (two lessons, a lesson check, a pooled exam
// drawing four of six), two news items, a meeting, a checklist, two library pictures (plain panels in local
// R2), two gear items and a fault, two shoots, and progress for the fixture volunteer Sam
// (a lesson, a quiz try, a path step, practice results). Run dev-session.mjs first or after;
// the order does not matter.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
	SEED_MEDIA_HEIGHT,
	SEED_MEDIA_IDS,
	SEED_MEDIA_WIDTH,
	placeholderPng,
	seedSql
} from './dev-seed-lib.mjs';

const args = process.argv.slice(2);
if (args.includes('--help') || args.includes('-h')) {
	console.log(
		'Usage: node scripts/dev-seed.mjs\nSeeds the LOCAL D1 and local R2 with placeholder content. Refuses --remote.'
	);
	process.exit(0);
}
if (args.length) {
	console.error(
		`Refusing to run with ${args.join(' ')}: this script only ever writes to the local database.`
	);
	process.exit(2);
}

const wrangler = (...a) =>
	execFileSync('npx', ['wrangler', ...a], {
		stdio: 'inherit',
		shell: process.platform === 'win32'
	});

const dir = mkdtempSync(join(tmpdir(), 'cv-dev-seed-'));
try {
	wrangler('d1', 'migrations', 'apply', 'crestview-media-hub', '--local');
	const sqlFile = join(dir, 'seed.sql');
	writeFileSync(sqlFile, seedSql(new Date()).join('\n') + '\n');
	wrangler('d1', 'execute', 'crestview-media-hub', '--local', `--file=${sqlFile}`);

	const colours = [
		[88, 110, 140],
		[140, 110, 88]
	];
	SEED_MEDIA_IDS.forEach((id, i) => {
		const png = join(dir, `${id}.png`);
		writeFileSync(png, placeholderPng(SEED_MEDIA_WIDTH, SEED_MEDIA_HEIGHT, colours[i]));
		wrangler(
			'r2',
			'object',
			'put',
			`crestview-media-hub-media/media/${id}/${SEED_MEDIA_WIDTH}.jpg`,
			'--local',
			`--file=${png}`,
			'--content-type=image/png'
		);
	});
	console.log('\nSeeded the local database (placeholder content, Sam is the volunteer).');
} finally {
	rmSync(dir, { recursive: true, force: true });
}
