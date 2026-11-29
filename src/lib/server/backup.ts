// The daily backup of what only the hub holds (docs/BACKUPS.md). The 5-minute pull
// (/api/pull) calls maybeBackup, which runs once a day after 03:00 church time: every table
// that is not a copy of the Sheet goes to R2 as NDJSON under backups/<date>/, then a
// manifest (written last, so a folder with a manifest is complete) that also lists the R2
// files by key, size and etag. Old backups are pruned by the same run. It never throws, and
// what happened is kept in `audit` for the "Backup" lamp on /admin.
import {
	BACKUP_PREFIX,
	EPHEMERAL_TABLES,
	FORMAT,
	MANIFEST,
	MIRROR_TABLES,
	discoverTables,
	ndjsonParts,
	prunePlan,
	sha256,
	type FileEntry,
	type Manifest,
	type ObjectEntry,
	type TableEntry
} from '#lib/backup-format.js';
import { audit, todayIso } from './db.js';

const TIME_ZONE = 'America/New_York';
export const BACKUP_HOUR = 3;
/** After a failed or unfinished run, wait this long before trying again. */
export const RETRY_MS = 60 * 60 * 1000;
/** A run that started this long ago and never reported is taken to have died. */
export const STUCK_MS = 15 * 60 * 1000;

const hourOf = (now: Date) =>
	Number(
		new Intl.DateTimeFormat('en-US', {
			timeZone: TIME_ZONE,
			hour: '2-digit',
			hourCycle: 'h23'
		}).format(now)
	);

async function listAll(bucket: R2Bucket, prefix?: string): Promise<R2Object[]> {
	const out: R2Object[] = [];
	let cursor: string | undefined;
	do {
		const page = await bucket.list({ prefix, cursor, limit: 1000 });
		out.push(...page.objects);
		cursor = page.truncated ? page.cursor : undefined;
	} while (cursor);
	return out;
}

const dateOf = (key: string) => key.slice(BACKUP_PREFIX.length).split('/')[0];

async function lastMigration(db: D1Database): Promise<string | null> {
	try {
		const row = await db
			.prepare(`SELECT name FROM d1_migrations ORDER BY id DESC LIMIT 1`)
			.first<{ name: string }>();
		return row?.name ?? null;
	} catch {
		return null; // the test database has no migrations table
	}
}

/** Take today's backup and prune old ones. Throws on any failure. */
export async function runBackup(
	db: D1Database,
	bucket: R2Bucket,
	now = new Date()
): Promise<Manifest> {
	const date = todayIso(now);
	const folder = `${BACKUP_PREFIX}${date}/`;
	// A half-written folder from an earlier try must not look complete while this one runs.
	await bucket.delete(folder + MANIFEST);

	const tables: TableEntry[] = [];
	for (const t of await discoverTables(db)) {
		const files: FileEntry[] = [];
		let part = 0;
		for await (const { text, rows } of ndjsonParts(db, t)) {
			part++;
			const key = `${folder}${t.name}${part > 1 ? `.${part}` : ''}.ndjson`;
			const bytes = new TextEncoder().encode(text);
			await bucket.put(key, bytes, { httpMetadata: { contentType: 'application/x-ndjson' } });
			files.push({ key, rows, bytes: bytes.length, sha256: await sha256(bytes) });
		}
		tables.push({
			name: t.name,
			rows: files.reduce((n, f) => n + f.rows, 0),
			columns: t.columns,
			pk: t.pk,
			parents: t.parents,
			files
		});
	}

	const objects: ObjectEntry[] = (await listAll(bucket))
		.filter((o) => !o.key.startsWith(BACKUP_PREFIX))
		.map((o) => ({ key: o.key, size: o.size, etag: o.etag }));

	const stored = await listAll(bucket, BACKUP_PREFIX);
	const complete = new Set(
		stored.filter((o) => o.key.endsWith(`/${MANIFEST}`)).map((o) => dateOf(o.key))
	);
	const previous = [...complete]
		.filter((d) => d < date)
		.sort()
		.at(-1);
	let goneSinceLast: string[] = [];
	if (previous) {
		const body = await bucket.get(`${BACKUP_PREFIX}${previous}/${MANIFEST}`);
		const before = body ? (JSON.parse(await body.text()) as Manifest) : null;
		const here = new Set(objects.map((o) => o.key));
		goneSinceLast = (before?.objects ?? []).map((o) => o.key).filter((k) => !here.has(k));
	}

	const manifest: Manifest = {
		format: FORMAT,
		date,
		startedAt: now.toISOString(),
		finishedAt: new Date().toISOString(),
		lastMigration: await lastMigration(db),
		excluded: { mirror: [...MIRROR_TABLES], ephemeral: [...EPHEMERAL_TABLES] },
		tables,
		objects,
		goneSinceLast
	};
	await bucket.put(folder + MANIFEST, JSON.stringify(manifest, null, '\t'), {
		httpMetadata: { contentType: 'application/json' }
	});

	complete.add(date);
	const found = [...new Set([...stored.map((o) => dateOf(o.key)), date])]
		.filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d))
		.map((d) => ({ date: d, complete: complete.has(d) }));
	const drop = new Set(prunePlan(found, date));
	// Manifests go first, so a prune cut short never leaves a folder that looks complete.
	const old = stored
		.map((o) => o.key)
		.filter((k) => drop.has(dateOf(k)))
		.sort((a, b) => Number(b.endsWith(MANIFEST)) - Number(a.endsWith(MANIFEST)));
	for (let i = 0; i < old.length; i += 1000) await bucket.delete(old.slice(i, i + 1000));

	return manifest;
}

interface Event {
	at: string;
	action: string;
	detail: string;
}

const latest = (db: D1Database, ...actions: string[]) =>
	db
		.prepare(
			`SELECT at, action, detail FROM audit
			 WHERE action IN (${actions.map(() => '?').join(', ')}) ORDER BY id DESC LIMIT 1`
		)
		.bind(...actions)
		.first<Event>();

export type BackupOutcome = 'early' | 'done' | 'waiting' | 'written' | 'failed';

/** What the pull calls: today's backup if it is due. Never throws. */
export async function maybeBackup(
	db: D1Database,
	bucket: R2Bucket,
	now = new Date()
): Promise<BackupOutcome> {
	try {
		if (hourOf(now) < BACKUP_HOUR) return 'early';
		const ok = await latest(db, 'backup');
		if (ok && todayIso(new Date(ok.at)) === todayIso(now)) return 'done';
		const tried = await latest(db, 'backup-start');
		if (tried && now.getTime() - Date.parse(tried.at) < RETRY_MS) return 'waiting';
		await record(db, now, 'backup-start', {});
		const m = await runBackup(db, bucket, now);
		await record(db, now, 'backup', {
			date: m.date,
			tables: m.tables.length,
			rows: m.tables.reduce((n, t) => n + t.rows, 0),
			files: m.objects.length,
			gone: m.goneSinceLast.length
		});
		return 'written';
	} catch (e) {
		console.error('backup failed', e);
		try {
			await record(db, now, 'backup-failed', {
				message: String((e as Error)?.message ?? e).slice(0, 200)
			});
		} catch (inner) {
			console.error('backup failure not recorded', inner);
		}
		return 'failed';
	}
}

/** `audit` stamped with the run's clock, so the day it counts for is the day it ran for. */
async function record(db: D1Database, now: Date, action: string, detail: unknown) {
	await audit(db, 'backup', action, detail);
	await db
		.prepare(`UPDATE audit SET at = ? WHERE id = (SELECT MAX(id) FROM audit WHERE action = ?)`)
		.bind(now.toISOString(), action)
		.run();
}

export interface BackupStatus {
	/** late = nothing has failed, but the last good one is older than yesterday. */
	state: 'ok' | 'failed' | 'late' | 'none';
	/** The last good backup, ISO time. */
	lastOk: string | null;
	/** R2 files that the last good backup found missing since the one before. */
	gone: number;
}

export async function backupStatus(db: D1Database, now = new Date()): Promise<BackupStatus> {
	const [ok, last] = await Promise.all([
		latest(db, 'backup'),
		latest(db, 'backup', 'backup-start', 'backup-failed')
	]);
	let gone = 0;
	try {
		gone = ok ? Number((JSON.parse(ok.detail) as { gone?: number }).gone) || 0 : 0;
	} catch {
		gone = 0;
	}
	const lastOk = ok?.at ?? null;
	const failed =
		last?.action === 'backup-failed' ||
		(last?.action === 'backup-start' && now.getTime() - Date.parse(last.at) > STUCK_MS);
	if (failed) return { state: 'failed', lastOk, gone };
	if (!lastOk) return { state: 'none', lastOk, gone };
	const yesterday = todayIso(new Date(now.getTime() - 86_400_000));
	return { state: todayIso(new Date(lastOk)) >= yesterday ? 'ok' : 'late', lastOk, gone };
}
