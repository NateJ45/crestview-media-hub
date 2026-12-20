// Restore the hub's own tables from a daily backup (docs/BACKUPS.md). LOCAL D1 unless
// --remote, and it only reports unless --apply.
//
//   node scripts/restore-backup.mjs <yyyy-mm-dd> [--tables a,b | --all] [--apply]
//        [--add-missing] [--from <folder>] [--bucket-local] [--download-only]
//        [--remote --confirm restore-production-<yyyy-mm-dd>]
//
// The files come from the real R2 bucket (reading it changes nothing), or from the local
// one with --bucket-local, or from a folder already downloaded with --from. They hold real
// contact details: they are kept outside the repo and must never be committed.
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { dirname, join, relative, resolve, isAbsolute } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SHARED_TABLES, STAMPED_TABLES, bumpSql } from './data-version-lib.mjs';
import {
	BACKUP_PREFIX,
	FORMAT,
	MANIFEST,
	diffRows,
	discoverTables,
	encodeValue,
	parseNdjson,
	readRows,
	restoreSql,
	sha256,
	OLD_JOB_COLUMNS,
	readOldSundays,
	withCreativeSeats
} from '../src/lib/backup-format.ts';

const DATABASE = 'crestview-media-hub';
const BUCKET = 'crestview-media-hub-media';
const repo = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const wranglerBin = join(
	dirname(createRequire(import.meta.url).resolve('wrangler/package.json')),
	'bin',
	'wrangler.js'
);

function stop(message) {
	console.error(message);
	process.exit(1);
}

const argv = process.argv.slice(2);
const flags = new Set();
const values = {};
const rest = [];
const TAKES_VALUE = new Set(['--tables', '--from', '--confirm', '--persist-to']);
const SWITCHES = new Set([
	'--all',
	'--apply',
	'--add-missing',
	'--bucket-local',
	'--download-only',
	'--remote'
]);
for (let i = 0; i < argv.length; i++) {
	const a = argv[i];
	if (TAKES_VALUE.has(a)) values[a] = argv[++i] ?? stop(`${a} needs a value`);
	else if (SWITCHES.has(a)) flags.add(a);
	else if (a.startsWith('--')) stop(`Unknown option ${a}`);
	else rest.push(a);
}
const [date] = rest;
if (rest.length !== 1 || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
	stop('Usage: node scripts/restore-backup.mjs <yyyy-mm-dd> [--tables a,b | --all] [--apply]');
}
const remote = flags.has('--remote');
const apply = flags.has('--apply');
const where = remote ? '--remote' : '--local';
const persist = values['--persist-to'] ? ['--persist-to', resolve(values['--persist-to'])] : [];
const phrase = `restore-production-${date}`;
if (apply && remote && values['--confirm'] !== phrase) {
	stop(
		`This would write to the LIVE database. Read docs/BACKUPS.md, run it without --apply ` +
			`first, then add: --confirm ${phrase}`
	);
}

function wrangler(args) {
	return execFileSync(process.execPath, [wranglerBin, ...args], {
		cwd: repo,
		encoding: 'utf8',
		maxBuffer: 512 * 1024 * 1024,
		stdio: ['ignore', 'pipe', 'pipe']
	});
}

const inside = (child, parent) => {
	const r = relative(parent, child);
	return r === '' || (!r.startsWith('..') && !isAbsolute(r));
};

// Where the downloaded files live: never inside the repo.
const folder = values['--from']
	? resolve(values['--from'])
	: join(process.env.LOCALAPPDATA ?? homedir() ?? tmpdir(), 'crestview-hub-backups', date);
if (inside(folder, repo)) stop('Keep backup files outside the repo.');

// The local database and bucket through wrangler's own bindings: one process, real values.
// Nothing here can reach the live account (remoteBindings off).
let proxy;
async function local() {
	if (!proxy) {
		const { getPlatformProxy } = await import('wrangler');
		proxy = await getPlatformProxy({
			configPath: join(repo, 'wrangler.jsonc'),
			persist: {
				path: join(resolve(values['--persist-to'] ?? join(repo, '.wrangler/state')), 'v3')
			},
			remoteBindings: false
		});
	}
	return proxy.env;
}

async function fetchFile(key) {
	// With --from, the folder is one day's backup: the files sit directly in it.
	const file = join(folder, key.slice(`${BACKUP_PREFIX}${date}/`.length));
	if (!values['--from']) {
		mkdirSync(dirname(file), { recursive: true });
		rmSync(file, { force: true });
		if (flags.has('--bucket-local')) {
			const object = await (await local()).MEDIA.get(key);
			if (object) writeFileSync(file, new Uint8Array(await object.arrayBuffer()));
		} else {
			try {
				wrangler(['r2', 'object', 'get', `${BUCKET}/${key}`, '--file', file, '--remote']);
			} catch (e) {
				stop(`Could not read ${key}: ${String(e.stderr || e.message).trim()}`);
			}
		}
	}
	if (!existsSync(file)) stop(`Missing file: ${file}`);
	return readFileSync(file);
}

/** Leave, closing the local bindings first so Node can exit. */
async function done() {
	await proxy?.dispose();
	process.exit(0);
}

const manifest = JSON.parse(
	(await fetchFile(`${BACKUP_PREFIX}${date}/${MANIFEST}`)).toString('utf8')
);
if (manifest.format !== FORMAT) stop(`This script reads format ${FORMAT} backups.`);

console.log(
	`Backup ${manifest.date}: ${manifest.tables.length} tables, ${manifest.objects.length} files ` +
		`listed, last migration ${manifest.lastMigration ?? 'unknown'}`
);
if (manifest.goneSinceLast?.length) {
	console.log(
		`WARNING: ${manifest.goneSinceLast.length} R2 files went missing before this backup.`
	);
}

const wanted = values['--tables']?.split(',').map((s) => s.trim());
const unknown = (wanted ?? []).filter((n) => !manifest.tables.some((t) => t.name === n));
if (unknown.length) stop(`Not in this backup: ${unknown.join(', ')}`);
if (apply && !wanted && !flags.has('--all')) stop('Say what to restore: --tables a,b or --all');
// A day's jobs are its assignment rows, so asking for the days brings them too.
if (wanted?.includes('av_sundays') && !wanted.includes('assignments')) wanted.push('assignments');
// Photo and Video are assignment rows too, and `creative_slots` a copy kept in step (0241): both or neither.
if (wanted?.includes('assignments') || wanted?.includes('creative_slots'))
	for (const n of ['assignments', 'creative_slots'])
		if (!wanted.includes(n) && manifest.tables.some((t) => t.name === n)) wanted.push(n);
const chosen = manifest.tables.filter((t) => !wanted || wanted.includes(t.name));

const rowsOf = new Map();
for (const t of flags.has('--download-only') ? manifest.tables : chosen) {
	const rows = [];
	for (const f of t.files) {
		const bytes = await fetchFile(f.key);
		if ((await sha256(bytes)) !== f.sha256) stop(`${f.key} does not match its checksum.`);
		rows.push(...parseNdjson(bytes.toString('utf8')));
	}
	if (rows.length !== t.rows) stop(`${t.name}: expected ${t.rows} rows, found ${rows.length}`);
	rowsOf.set(t.name, rows);
}
console.log(`Checksums and row counts match. Files are in ${folder}`);
if (flags.has('--download-only')) await done();

// A backup from before 0225 keeps the six old jobs on av_sundays; before 0222, nowhere else.
const oldDays = chosen.find((t) => t.name === 'av_sundays' && t.columns.includes('trad_stream'));
if (oldDays) {
	const { days, seats } = readOldSundays(rowsOf.get('av_sundays'));
	oldDays.columns = oldDays.columns.filter((c) => !OLD_JOB_COLUMNS[c]);
	rowsOf.set('av_sundays', days);
	if (!manifest.tables.some((t) => t.name === 'assignments')) {
		const columns = ['service_id', 'slot', 'person', 'version', 'changed_at', 'changed_by'];
		const pk = ['service_id', 'slot'];
		chosen.push({ name: 'assignments', columns, pk, parents: [], keep: true });
		rowsOf.set('assignments', seats);
	}
}

// A backup from before 0241 has the first Photo and Video in creative_slots alone.
if (rowsOf.has('assignments') && rowsOf.has('creative_slots'))
	rowsOf.set(
		'assignments',
		withCreativeSeats(rowsOf.get('assignments'), rowsOf.get('creative_slots'))
	);

// A backup from before 0231 has no Worship jobs: restoring `jobs` from it keeps the band's seats.
const oldJobs = chosen.find((t) => t.name === 'jobs' && !t.columns.includes('part'));
if (oldJobs) oldJobs.keep = true;
// Nor the band's numbers, before 0232.
const oldNumbers = chosen.find((t) => t.name === 'type_jobs' && !t.columns.includes('optional'));
if (oldNumbers) oldNumbers.keep = true;

/** The live database, read only, through wrangler. Only whole numbers are ever bound. */
function remoteReader() {
	const query = (sql) => {
		const out = wrangler(['d1', 'execute', DATABASE, '--remote', '--json', '--command', sql]);
		return Promise.resolve({ results: JSON.parse(out.slice(out.indexOf('[')))[0].results });
	};
	return {
		prepare: (sql) => ({
			all: () => query(sql),
			bind: (...v) => ({
				all: () => {
					if (!v.every(Number.isSafeInteger)) stop('unexpected value in a read');
					return query(sql.replace(/\?(\d+)/g, (_, n) => String(v[n - 1])));
				}
			})
		})
	};
}

/** A table as it is now, in the backup's shape. */
async function currentRows(db, table) {
	const out = [];
	for await (const page of readRows(db, table)) {
		for (const row of page) {
			// wrangler --json prints binary values as the text "[1, 2, 3]".
			if (remote) {
				for (const c of table.blobColumns) {
					if (typeof row[c] === 'string') row[c] = encodeValue(JSON.parse(row[c]));
				}
			}
			out.push(row);
		}
	}
	return out;
}

const db = remote ? remoteReader() : (await local()).DB;
const names = new Set(chosen.map((t) => t.name));
const here = new Map((await discoverTables(db, names)).map((t) => [t.name, t]));

const plan = [];
console.log(`\nCompared with the ${remote ? 'LIVE' : 'local'} database:`);
console.log('table                    backup   missing   changed   only in db');
for (const t of chosen) {
	const target = here.get(t.name);
	if (!target) stop(`The database has no table ${t.name}. Apply the migrations first.`);
	const lost = t.columns.filter((c) => !target.columns.includes(c));
	if (lost.length) stop(`${t.name} lacks ${lost.join(', ')}. Apply the migrations first.`);
	const current = await currentRows(db, target);
	const rows = rowsOf.get(t.name);
	const diff = diffRows(rows, current, t.columns, t.pk);
	console.log(
		`${t.name.padEnd(24)} ${String(rows.length).padStart(6)} ${String(diff.missing.length).padStart(9)} ` +
			`${String(diff.changed).padStart(9)} ${String(diff.extra).padStart(12)}`
	);
	const addMissing = flags.has('--add-missing');
	if (addMissing && !t.pk.length && diff.missing.length) {
		console.log(`  ${t.name} has no primary key: rows are compared whole.`);
	}
	// A table that is only partly restored is not expected to match the rest of the database.
	const differs = diff.missing.length || (!addMissing && (diff.changed || (!t.keep && diff.extra)));
	if (differs) plan.push({ ...t, rows: addMissing ? diff.missing : rows });
}

if (!apply) {
	console.log('\nDry run: nothing was written. Add --apply to restore.');
	await done();
}
if (!plan.length) {
	console.log('\nNothing differs: nothing to write.');
	await done();
}

if (remote) {
	console.log('\nBookmark of the database as it is now (to undo with d1 time-travel restore):');
	console.log(wrangler(['d1', 'time-travel', 'info', DATABASE]).trim());
}
await proxy?.dispose(); // let go of the local files before wrangler writes them
const sqlFile = join(tmpdir(), `crestview-restore-${date}-${process.pid}.sql`);
// Tables the Workers keep in memory between requests (timing.ts SHARED_TABLES) get their stamp
// bumped in the same file, or a running Worker would keep serving its old copy.
const bumps = bumpSql(
	...plan.map((t) => t.name).filter((n) => [...SHARED_TABLES, ...STAMPED_TABLES].includes(n))
);
writeFileSync(
	sqlFile,
	[...restoreSql(plan, !flags.has('--add-missing')), ...bumps].join('\n') + '\n'
);
try {
	wrangler(['d1', 'execute', DATABASE, where, ...persist, '--yes', '--file', sqlFile]);
} catch (e) {
	stop(`The restore failed, nothing was changed:\n${String(e.stderr || e.message).trim()}`);
} finally {
	rmSync(sqlFile, { force: true });
}
console.log(`\nRestored ${plan.map((t) => `${t.name} (${t.rows.length})`).join(', ')}.`);
console.log('Run the same command without --apply to check that nothing is missing or changed.');
