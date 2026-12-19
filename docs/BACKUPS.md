# Backups and restore

Written 2026-11-29. What is protected, how the daily backup works, and how to put things back.

## What protects what

| Data                                                                                              | Protection                                                                                                                                        | How long                            |
| ------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------- |
| The rota mirror (`people`, `services`, `away`, `draft`, `training`, `checklists`, `logs`, `meta`) | Daily backup to R2 like any hub table. Since the Sheet was retired (2026-12-09) the mirror is the pull's own base, so nothing else can rebuild it | 30 days, then weekly to 6 months    |
| The whole D1 database                                                                             | Cloudflare Time Travel: rewind the whole database in place                                                                                        | 30 days on a paid plan (1)          |
| The hub's own D1 tables                                                                           | Daily backup to R2 (below), once this is deployed                                                                                                 | 30 days, then weekly to 6 months    |
| The Creative rota (`creative_*`)                                                                  | Daily backup to R2. These are the master, not a copy                                                                                              | 30 days, then weekly to 6 months    |
| The AV rota (`av_*`, `av_leaders`, `av_draft*`)                                                   | Daily backup to R2. These are the master, and the history of changes is only here                                                                 | 30 days, then weekly to 6 months    |
| R2 files (pictures, video, worship documents, avatars)                                            | Not copied. Listed in each day's manifest, so a loss shows up. No versioning                                                                      | None until step "Protect the files" |
| The Google Sheet                                                                                  | Retired 2026-12-09. Its Drive copies are a frozen record only, never a restore source                                                             | n/a                                 |

(1) Time Travel keeps 7 days on the free plan and 30 on the paid one. On 2026-11-29 a
bookmark more than 7 days old (the day the database was made) could still be read, which
points to the paid plan. Check the plan in the dashboard.

Time Travel cannot bring back one table without rewinding everything else, and goes with
the database if the database is deleted. R2 has no object versioning. The backups sit in
the same Cloudflare account and bucket as the files, so they do not help if the account or
the bucket is lost: keep a copy elsewhere now and then (step "A copy outside Cloudflare").

## What the Sheet held, and where it is now

The Google Sheet was retired on 2026-12-09. Everything it held lives in D1 and is in the daily backup.

| The Sheet held                   | Now in D1                                                                                  |
| -------------------------------- | ------------------------------------------------------------------------------------------ |
| Roster                           | `av_people` (the master), `people` (mirror)                                                |
| Setup cells and special services | `av_setup`, `av_specials`                                                                  |
| Schedule rows and slots          | `av_sundays`, `assignments` (the master), `services` (mirror)                              |
| Training                         | `av_training`, `training` (mirror)                                                         |
| Away                             | `away_dates` (the master), `away` (mirror)                                                 |
| Draft Rota                       | `av_draft`, `av_draft_meta`, `av_draft_history`; `draft` (mirror)                          |
| Setup C10 leaders                | `av_leaders`                                                                               |
| Creative columns                 | `creative_members`, `creative_contacts`, `creative_marks`, `assignments` (Photo and Video) |
| Checklists                       | `documents` rows of kind `checklist` (`checklists` is a frozen mirror copy)                |
| Form logs                        | `logs` (mirror), `creative_forms`, `av_history`                                            |
| Pick lists and version           | `meta` (mirror)                                                                            |

## One thing `wrangler d1 export` cannot do

The document library keeps a full-text index in a virtual table (`library_fts`), and D1 will
not export a database that has one. The daily backup and Time Travel are not affected: the
backup skips the index and restoring `library_items` rebuilds it through triggers.

## The daily backup

- **When**: the first 5-minute pull (`/api/pull`) after 03:00 church time, once a day. It
  rides the pull because the pull already arrives every 5 minutes from a verified caller;
  a second cron trigger would need a custom Worker entry and a config change. The run is
  awaited after the mirror rebuild (the caller is a Durable Object alarm with minutes to spare)
  and never throws. If the realtime
  sidecar stops, so does the backup, and the lamp turns amber ("Overdue").
- **What**: every D1 table found in `sqlite_master`, except the search index (`DERIVED_TABLES`: rebuilt from the other tables; run "Reindex
  everything" in Setup after a restore) and the short-lived sign-in tables (`EPHEMERAL_TABLES`:
  `session`, `verification`, `rateLimit`, `signin_limits`), both in `src/lib/backup-format.ts`.
  The rota mirror (`MIRROR_TABLES`) is included (the manifest's `excluded.mirror` is empty).
  Accounts and passkeys are included. A new table is picked up with no change.
- **Where**: R2 bucket `crestview-media-hub-media`, `backups/<yyyy-mm-dd>/<table>.ndjson`
  (large tables in parts, `<table>.2.ndjson`) and `manifest.json`, written last, with row
  counts, SHA-256 checksums, the newest migration, and every other file in the bucket (key,
  size, etag). Binary values are `{"$blob": "<base64>"}`.
- **Kept**: every day for 30 days, then the last one of each week to about 6 months.
- **Seen**: the "Backup" lamp on `/admin` (coordinators and admins): "Saved, last backup:
  today 03:10", "Failed", "Overdue", or "Check" with the number of files that disappeared
  since the day before. The runs are `audit` rows (`backup-start`, `backup`,
  `backup-failed` with the message). A failed run is tried again after an hour.

The files hold real names and contact details. Nothing in the app serves `backups/` (the
media routes only read `media/` and `worship/` keys named by database rows), and the bucket
has no public address. Never turn on public access for it, and never commit a backup.
A record deleted in the hub stays in old backups for up to 6 months.

The tables are read one after another, so a change made during the few seconds of a run
can be half in it.

## Restore runbook

Needs this repo, `npm install`, and `npx wrangler login` (or an API token) for the account.

1. **Pick the date.** The last good one is on the "Backup" lamp on `/admin` (Today, Overview),
   and again in the System part of Logs (`/admin/feedback?show=logs`, in Hub upkeep). Dates are church time.
2. **Rehearse on your machine** (nothing live is touched; the backup is only read):

```powershell
npx wrangler d1 migrations apply crestview-media-hub --local
```

```powershell
node scripts/restore-backup.mjs 2026-12-01 --tables enquiries,confirmations
```

This is a dry run: it downloads the files, checks every checksum and row count, and prints
for each table how many rows are `missing`, `changed` or `only in db`. Files are kept in
`%LOCALAPPDATA%\crestview-hub-backups\<date>`, outside the repo. Delete that folder when
you have finished.

3. **Restore locally** and look at the result:

```powershell
node scripts/restore-backup.mjs 2026-12-01 --tables enquiries,confirmations --apply
```

Rota dates live in `av_sundays` and who is on each job in `assignments`: asking for
`av_sundays` restores both. Photo and Video are `assignments` rows too since migration 0241
(2026-12-15): `creative_slots` and `assignments` always come back together, and the script adds
Photo and Video to `assignments` from a backup made before it. A backup from before 2026-12-14 keeps the jobs on
`av_sundays`, and the script turns them into `assignments` rows.

4. **Choose how.** By default each chosen table is emptied and refilled, so it becomes
   exactly what it was that day: anything newer in it is lost. `--add-missing` only puts
   back rows that are gone and leaves the rest alone; prefer it when something was deleted.
5. **The live database.** Dry run first, and read the numbers:

```powershell
node scripts/restore-backup.mjs 2026-12-01 --tables enquiries --add-missing --remote
```

Then, only when you are sure:

```powershell
node scripts/restore-backup.mjs 2026-12-01 --tables enquiries --add-missing --remote --apply --confirm restore-production-2026-12-01
```

It prints a Time Travel bookmark before writing. To undo the restore:
`npx wrangler d1 time-travel restore crestview-media-hub --bookmark=<that bookmark>`
(this rewinds the whole database). The write is one transaction: it all happens or none.

6. **Check**: run the same command without `--apply`; `missing` should be 0. Open the page
   that shows the data.

Other options: `--all` (every table in the backup), `--from <folder>` (files you already
have), `--download-only` (fetch and verify, nothing else), `--bucket-local` (read the local
R2, for testing).

Restoring `audit`, `documents` or `user` over newer data loses what happened since; name
tables one by one unless the database is empty.

### The database is gone

1. `npx wrangler d1 create crestview-media-hub`, put the new id in `wrangler.jsonc`
   (then the repo's `npm run gen` rule), `npm run db:migrate`.
2. Restore with `--all --remote --apply --confirm restore-production-<date>`.
3. Deploy. The restore brings the rota mirror back too (the Sheet no longer exists to refill it), so run one forced pull afterwards (Rota sync, "Check now") to rebuild the mirror from it and the hub tables. People sign in again.

### Files are missing from R2

The lamp says how many; `goneSinceLast` in that day's `manifest.json` names them, and
older manifests give their sizes and etags. The backup cannot bring file contents back:
re-upload them (media originals live with the Media Team, worship documents in the
planner's email), or use your outside copy.

### Going back from migration 0248 (live run tables, 2026-12-19)

Rehearsed before release on a throwaway cloud database loaded with that day's backup.

1. **Put the code back first.** Revert the pull request and let it deploy. The tables can stay: the
   version before 0248 passed its whole test suite against them. Until it is undone, a run or a file
   that belongs to a special service then reads as "special", or as Traditional or Contemporary on
   that date, so move or archive such files.
2. **Only if rows are wrong**, rewind the database with Time Travel. It rewinds **everything** in the
   hub to that moment, so write down what changed since. Take the bookmark just before a release:

   ```powershell
   npx wrangler d1 time-travel info crestview-media-hub
   ```

   `npx wrangler d1 time-travel restore crestview-media-hub --timestamp=<before the deploy>` goes
   back, and prints the bookmark that undoes the rewind. Put the code back as well, or the next
   deploy runs 0248 again.

A migration that loses a row stops by itself: 0248 compares each copy with the old table, and on the
trial a copy made one row short was refused with nothing kept.

### Restore rehearsed

- **2026-12-19** (before migration 0248): a fresh backup of the live database (299 tables, 5,902 rows), restored into a throwaway cloud database with the migrations to 0247. Compared table by table: identical. Then 0248 on it: every row the same, two new columns (`live_runs.title`, `worship_docs.target`), only the five tables it names changed. Rewound with Time Travel: identical to before. The throwaway database and the copies were deleted afterwards; the live database was only read.
- **2026-12-08** (rota cutover step A0): that day's backup, every table (208 tables, 3,048
  rows), restored into a scratch local D1 (`--persist-to` a temporary folder) after
  applying the migrations to it. All checksums and row counts matched, and a second dry run
  compared every row: nothing missing, changed or extra. About 8 minutes end to end
  (migrations 52 seconds, the rest mostly downloading the files); the compare run from
  already downloaded files took 6 seconds. The scratch database and the downloaded files
  were deleted afterwards. The live database was not touched. A restore of the live
  database was not rehearsed.
- **2026-12-10** (before the whole team starts using the hub): the previous night's backup (2026-12-10), read from the real R2 bucket, every table (259 tables, 4,110 rows, migrations to `0205_band_practice.sql`), restored into a scratch local D1 with `--all --apply --persist-to` after applying the migrations to it. The manifest's checksums and row counts matched, and a second dry run compared every row: nothing missing, changed or extra, in every table. The live database was not touched (the bucket was only read). The scratch database and the downloaded files, which hold real names, were deleted afterwards. Slowest part: downloading the 442 files and the migrations. The tables with no rows that day (the band rota, chat extras, events, galleries, shot spots, gear upkeep, songs, todos and so on) restored as empty, as the manifest said.

```powershell
npx wrangler d1 migrations apply crestview-media-hub --local --persist-to $env:TEMP\restore-scratch
```

```powershell
node scripts/restore-backup.mjs 2026-12-08 --all --apply --persist-to $env:TEMP\restore-scratch
```

## Steps for Nathan (not done by this change)

### Protect the files

R2 has no versioning. A **bucket lock** stops objects being deleted or overwritten for a
set time. Suggested, 30 days on the two file folders (run only when you have decided):

```powershell
npx wrangler r2 bucket lock add crestview-media-hub-media media-30d media/ --retention-days 30
```

```powershell
npx wrangler r2 bucket lock add crestview-media-hub-media worship-30d worship/ --retention-days 30
```

What this blocks for 30 days after a file is written: choosing a different poster for a
video (`media/<id>/poster.jpg` is overwritten), and the same worship email importing again
over its file. If either matters, leave that folder unlocked. Do not lock `backups/`: the
job rewrites a day's files on a retry and prunes old ones.

### A copy outside Cloudflare

Once a month, fetch the latest backup and move it somewhere private (an encrypted drive,
not a shared folder):

```powershell
node scripts/restore-backup.mjs 2026-12-01 --download-only
```

That copies the tables only, not the pictures and videos.

### After the first deploy

1. The morning after, check the `/admin` lamp says "Saved".
2. Run the dry run above for that date. A backup you have never restored is not a backup.
3. If the lamp says "Failed" with a subrequest or CPU limit, the account is on the free
   plan: say so and the job will be split across several pulls.
