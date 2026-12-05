// Loads a gear register and (optionally) panic cards from JSON into the hub's D1.
//
//   node scripts/booth-import.mjs <gear-register.json> [--panic <panic-cards.json>] [--local | --remote --yes-remote]
//
// Dry run by default: prints counts and what is wrong with each skipped row, writes nothing.
// --local writes to the LOCAL D1 through wrangler (the same way scripts/dev-session.mjs does).
// --remote is the live database: it refuses without --yes-remote, and is only for when Nathan
// has said so. Upserts only: re-running changes nothing that did not change, never touches a
// row a coordinator has since edited or archived, and deletes nothing. The input files stay
// where they are; nothing is copied into the repo. docs/REFERENCE.md "Booth import".
import { execFileSync } from 'node:child_process';
import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildSql, d1NameFrom, parseArgs, planGear, planPanic } from './booth-import-lib.mjs';

const args = parseArgs(process.argv.slice(2));
if (args.errors.length) {
	for (const e of args.errors) console.error(e);
	process.exit(1);
}

const readJson = (file) => {
	try {
		return JSON.parse(readFileSync(file, 'utf8'));
	} catch (e) {
		console.error(`Cannot read ${file}: ${e.message}`);
		process.exit(1);
	}
};

const gearPlan = planGear(readJson(args.gearFile));
const gearIds = new Set(gearPlan.ok.map((r) => r.value.id));
const panicPlan = args.panicFile ? planPanic(readJson(args.panicFile), gearIds) : null;

function report(label, plan, total) {
	console.log(`${label}: ${plan.ok.length} valid, ${plan.skipped.length} skipped (of ${total}).`);
	for (const s of plan.skipped) console.log(`  row ${s.index + 1}: ${s.problems.join(' ')}`);
	for (const [k, n] of Object.entries(plan.dropped))
		console.log(`  "${k}" has no column in the app (${n} row(s)): not imported.`);
	for (const w of plan.warnings ?? []) console.log(`  ${w}`);
}
report('Gear', gearPlan, gearPlan.ok.length + gearPlan.skipped.length);
if (panicPlan) report('Panic cards', panicPlan, panicPlan.ok.length + panicPlan.skipped.length);

if (args.mode === 'dry') {
	console.log('Dry run: nothing written. Add --local to write the local database.');
	process.exit(0);
}

const dbName = d1NameFrom(readFileSync('wrangler.jsonc', 'utf8'));
if (!dbName) {
	console.error('No database_name found in wrangler.jsonc.');
	process.exit(1);
}
const sql = buildSql(gearPlan, panicPlan, new Date().toISOString());
if (!sql) {
	console.log('Nothing valid to write.');
	process.exit(0);
}
const file = join(tmpdir(), `cv-booth-import-${process.pid}.sql`);
writeFileSync(file, sql);
try {
	execFileSync(
		'npx',
		[
			'wrangler',
			'd1',
			'execute',
			dbName,
			args.mode === 'remote' ? '--remote' : '--local',
			`--file=${file}`
		],
		{ stdio: 'inherit', shell: process.platform === 'win32' }
	);
	console.log(`Wrote ${args.mode} database "${dbName}".`);
} finally {
	rmSync(file, { force: true });
}
