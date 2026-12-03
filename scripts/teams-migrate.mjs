// Teams, step 6 (docs/TEAMS-PLAN.md "Grant migration"): move the old role grants into
// team_members, seed the Creative team, and report who a stricter row would lock out.
// Every command is a DRY RUN that only prints, unless --apply is given. The real data run is
// the lead session's, after review: this script is tested against a local sqlite copy only.
//
//   node scripts/teams-migrate.mjs grants                       # dry run: what would be copied
//   node scripts/teams-migrate.mjs grants --apply               # insert the team rows (source migrated)
//   node scripts/teams-migrate.mjs grants --apply --archive     # ... verify each, then archive the old grants
//   node scripts/teams-migrate.mjs seed [--list <path.md>]      # dry run: the Creative seed list
//   node scripts/teams-migrate.mjs seed --apply [--list <path>] # insert the seed rows (source seed)
//   node scripts/teams-migrate.mjs check <capability> --after <roles>   # read only: who would lose it
//
// --local runs against the local D1 (wrangler dev); the default is the live database. `check`
// never writes. --after is the whole proposed list, comma separated, for example
//   check social.read --after creative:member,coordinator,admin
// Optional for check: --admins "a@example.com,b@example.com" (the ADMIN_EMAILS secret is not
// readable here, so name admins to see them counted), --today yyyy-MM-dd.
// Names print to the terminal and to --list only. Never put the list in the repo. Needs Node 23.6+.
import { execFileSync } from 'node:child_process';
import { existsSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire, registerHooks } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

// The hub's TypeScript imports each other as './x' and '#lib/x.js': point Node at the .ts
// (the same hook as scripts/library-import.mjs).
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

const lib = await import('./teams-migrate-lib.mjs');

const DB = 'crestview-media-hub';
const args = process.argv.slice(2);
const command = args[0];
const flag = (name) => args.includes(name);
const value = (name) => {
	const i = args.indexOf(name);
	return i >= 0 ? args[i + 1] : null;
};
const where = flag('--local') ? '--local' : '--remote';
const apply = flag('--apply');
const archive = flag('--archive');

if (!['grants', 'seed', 'check'].includes(command) || (flag('--local') && flag('--remote'))) {
	console.error(
		'Usage: node scripts/teams-migrate.mjs grants|seed|check <capability> [--local] [--apply] [--archive] [--list <path>] [--after <roles>]'
	);
	process.exit(1);
}
if (archive && !apply) {
	console.error('--archive needs --apply (a dry run writes nothing).');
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
		console.error(`${e.stderr ?? ''}${e.stdout ?? ''}${e.message}`.slice(-2000));
		process.exit(1);
	}
};
const query = (sql) => {
	const out = wrangler(['d1', 'execute', DB, where, '--json', '--command', sql]);
	return JSON.parse(out.slice(out.indexOf('[')))[0].results;
};
/**
 * Run statements in one file. No BEGIN/COMMIT around them: D1 refuses SQL transactions
 * ("use state.storage.transaction()", checked with wrangler d1 execute --file --local), so the
 * guards are in the SQL itself: every insert is NOT EXISTS, every update has a WHERE, the audit
 * insert only fires for a row still live, and a re-run after a partial failure finishes the job.
 */
const write = (statements) => {
	if (!statements.length) return;
	const file = join(tmpdir(), `teams-migrate-${Date.now()}.sql`);
	writeFileSync(file, statements.join('\n'));
	try {
		wrangler(['d1', 'execute', DB, where, '--file', file, '--yes']);
	} finally {
		rmSync(file, { force: true });
	}
};

// --list holds names: it must be an absolute path outside the repo, and never another flag.
const listPath = value('--list');
if (flag('--list')) {
	const rel = listPath && isAbsolute(listPath) ? relative(ROOT, resolve(listPath)) : null;
	const inside = rel !== null && (rel === '' || (!rel.startsWith('..') && !isAbsolute(rel)));
	const bad =
		!listPath || listPath.startsWith('--')
			? '--list needs a file path.'
			: !isAbsolute(listPath)
				? '--list must be an absolute path outside the repo.'
				: inside
					? '--list is inside the repo; names must stay out of it. Pick a path outside.'
					: null;
	if (bad) {
		console.error(bad);
		process.exit(1);
	}
}

const today = value('--today') ?? lib.todayChurch();
const now = new Date().toISOString();
const target = where === '--local' ? 'local' : 'LIVE';
console.log(
	`${command} on the ${target} database, ${apply ? 'WRITING' : command === 'check' ? 'read only' : 'dry run'}.`
);
if (command === 'check' && !value('--admins'))
	console.log(
		'WARNING: --admins is missing. Admins keep every capability and are not counted, so the lists below may be short. Pass --admins "a@example.com,b@example.com".'
	);

if (command === 'grants') {
	const grants = query(lib.GRANTS_QUERY);
	const plan = lib.planGrants(grants, query(lib.MEMBERS_QUERY));
	console.log(
		`${grants.length} live old grants. To insert: ${plan.inserts.length}, to raise: ${plan.raises.length}, already there: ${plan.skips.length}.`
	);
	for (const w of plan.inserts) console.log(`  + ${lib.whoOf(w)}: ${w.team} ${w.level}`);
	for (const r of plan.raises)
		console.log(`  ^ ${lib.whoOf(r)}: ${r.team} ${r.from} to ${r.level}`);
	for (const s of plan.skips) console.log(`  = ${lib.whoOf(s)}: ${s.team} ${s.level} (row exists)`);
	if (apply) {
		write(lib.grantsSql(plan, now));
		// Verify against what the database now holds, never against the plan.
		const missing = lib.unverifiedGrants(query(lib.GRANTS_QUERY), query(lib.MEMBERS_QUERY));
		if (missing.length) {
			console.error('NOT VERIFIED, nothing archived. Grants with no team row yet:');
			for (const m of missing) console.error(`  ${m.role}: ${m.who}`);
			process.exit(2);
		}
		console.log(`Verified: all ${grants.length} grants have their team row.`);
		if (archive) {
			write(lib.archiveSql(plan.grantIds, now));
			console.log(
				`Archived ${plan.grantIds.length} old grants (rows kept, revoked by ${lib.MIGRATOR}).`
			);
		} else if (grants.length) {
			console.log('Old grants are still live (the fallback). Add --archive to archive them.');
		}
	}
} else if (command === 'seed') {
	const since = lib.derivedSince(today);
	const setup = query(lib.SETUP_QUERY)[0]?.value;
	const coordinators = setup ? (JSON.parse(setup)?.coordinators ?? '') : '';
	const plan = lib.planSeed({
		actors: lib.actorsQueries(since).flatMap(query),
		people: query(lib.PEOPLE_QUERY),
		training: query(lib.TRAINING_QUERY),
		services: query(lib.SERVICES_QUERY(since)).map(lib.serviceOf),
		members: query(lib.MEMBERS_QUERY),
		today,
		skipNames: lib.parseCoordinators(coordinators)
	});
	console.log(
		`Since ${since}: to seed ${plan.add.length}, already Creative ${plan.covered.length}, coordinators ${plan.coordinators.length}, not on the Roster ${plan.unmatched.length}.`
	);
	for (const r of plan.add) console.log(`  + ${r.name} (${r.why})`);
	if (listPath) {
		writeFileSync(listPath, lib.seedMarkdown(plan, { today, since }));
		console.log(`List written to ${listPath} (outside the repo).`);
	}
	if (apply) {
		write(lib.seedSql(plan, now));
		console.log(`Seeded ${plan.add.length} Creative members (source seed).`);
	}
} else {
	const capability = args[1];
	const after = (value('--after') ?? '')
		.split(',')
		.map((s) => s.trim())
		.filter(Boolean);
	if (!capability || !after.length) {
		console.error(
			'check needs a capability and --after <roles>, for example --after creative:member,coordinator,admin'
		);
		process.exit(1);
	}
	if (apply) {
		console.error('check is read only; --apply does nothing here.');
		process.exit(1);
	}
	const since = lib.derivedSince(today);
	const setup = query(lib.SETUP_QUERY)[0]?.value;
	const traced = lib.USAGE_OF[capability];
	const report = lib.checkReport({
		capability,
		after,
		people: query(lib.PEOPLE_QUERY),
		grants: query(`SELECT id, subject, kind, role, name FROM role_grants WHERE revoked_at IS NULL`),
		members: query(lib.MEMBERS_QUERY),
		training: query(lib.TRAINING_QUERY),
		services: query(lib.SERVICES_QUERY(since)).map(lib.serviceOf),
		setupCoordinators: setup ? (JSON.parse(setup)?.coordinators ?? '') : '',
		adminEmails: value('--admins') ?? '',
		today,
		usage: traced ? lib.tally(lib.actorsQueries(since, { account: traced }).flatMap(query)) : null
	});
	console.log(
		`${capability}: ${report.before.length} can open it now, ${report.after.length} would after.`
	);
	console.log(`Lose it (${report.lost.length}): ${report.lost.join(', ') || 'nobody'}`);
	console.log(`Gain it (${report.gained.length}): ${report.gained.join(', ') || 'nobody'}`);
	if (!report.traced)
		console.log('This capability leaves no trace of who used it, so use is not checked.');
	else if (report.usedAndLost.length) {
		console.log(
			'USED it in the last 26 weeks and WOULD LOSE it (add them to the row or to Creative first):'
		);
		for (const u of report.usedAndLost) console.log(`  ${u.name} (${u.uses} actions)`);
	} else console.log('Nobody who used it in the last 26 weeks would lose it.');
}
