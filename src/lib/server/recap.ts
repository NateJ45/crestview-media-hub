// The Sunday recap on the server (docs/REFERENCE.md "Sunday recap", table `sunday_recaps`): gathered from
// the hub's own tables, on demand by a coordinator or by the pull on Monday morning, never by a
// public request. No outside API is called; the viewer number is typed in by a person. A
// refresh replaces the gathered facts and keeps the coordinator's words. Routes check
// `recap.manage` or `recap.own`.
import { jobsOf } from '#lib/team.js';
import {
	nextTimeFrom,
	ownPart,
	readRecapData,
	recapWords,
	type OwnPart,
	type RecapChecklist,
	type RecapData,
	type RecapPerson
} from '#lib/recap.js';
import { isAudience, type Audience } from '#lib/announcements.js';
import { CHURCH_TZ } from '#lib/service-status.js';
import { createAnnouncement } from './announcements.js';
import {
	addDays,
	audit,
	listChecklists,
	servicesInRange,
	stepIdAt,
	stepKey,
	todayIso
} from './db.js';
import { publishContent } from './documents.js';
import { confirmationsFor, isConfirmed } from './confirmations.js';
import { liveRunFor, type LiveRunSource } from './recap-live.js';
import { sundayTeam, thanksOn } from './thanks.js';
import { streamEvents } from './booth.js';
import { streamLine, streamSummary } from '#lib/booth.js';
import { recapLine, streamDayLine } from './chat-lines.js';
import { placeOn } from '#lib/service-words.js';

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** Gathers one day's facts. Null when nobody was on the rota that day or it has not come yet. */
export async function gatherRecap(
	db: D1Database,
	date: string,
	today: string,
	live: LiveRunSource = liveRunFor
): Promise<RecapData | null> {
	if (!DAY.test(date) || date > today) return null;
	const [rows, team] = await Promise.all([
		servicesInRange(db, date, `${date}~`),
		sundayTeam(db, date)
	]);
	if (!team.length) return null;
	const [confirms, lists, ticks, faults, run, thanks, stream] = await Promise.all([
		confirmationsFor(
			db,
			rows.map((r) => r.id)
		),
		listChecklists(db),
		db
			.prepare(
				`SELECT person, service_id, step FROM checklist_ticks
				 WHERE ticked = 1 AND service_id IN (SELECT value FROM json_each(?))`
			)
			.bind(JSON.stringify(rows.map((r) => r.id)))
			.all<{ person: string; service_id: string; step: string }>(),
		db
			.prepare(
				`SELECT what, state, stopping, card FROM faults
				 WHERE substr(happened_at, 1, 10) = ? AND archived_at IS NULL ORDER BY happened_at`
			)
			.bind(date)
			.all<{ what: string; state: string; stopping: number; card: string }>(),
		// A broken live source must not cost the recap.
		live(db, date).catch((e) => {
			console.error('[recap] live run failed', (e as Error).message);
			return null;
		}),
		thanksOn(db, date),
		// OBS's timeline from the booth bridge, as counts (never throws; none = no line).
		streamEvents(db, date).then(streamSummary)
	]);
	const ticked = new Set(ticks.results.map((t) => `${t.person}\n${t.service_id}\n${t.step}`));
	const served: RecapPerson[] = [];
	const checklists: RecapChecklist[] = [];
	for (const person of team) {
		const jobs: RecapPerson['jobs'] = [];
		let confirmed = false;
		for (const row of rows) {
			const held = jobsOf(row, person);
			if (!held.length) continue;
			const yes = confirms.find((c) => c.person === person && c.serviceId === row.id);
			if (isConfirmed(row, person, yes)) confirmed = true;
			for (const j of held) {
				jobs.push({ role: j.role, service: placeOn(row) ?? j.service });
				const list = lists.find((l) => l.service === j.service && l.role === j.role);
				if (!list || !list.steps.length) continue;
				const done = list.steps.filter((_, i) =>
					ticked.has(`${person}\n${row.id}\n${stepKey(j.service, j.role, stepIdAt(list, i))}`)
				).length;
				checklists.push({
					person,
					service: j.service,
					role: j.role,
					done,
					total: list.steps.length
				});
			}
		}
		served.push({ person, jobs, confirmed });
	}
	return {
		date,
		served,
		checklists,
		faults: faults.results
			.filter((f) => f.what.trim())
			.map((f) => ({
				what: f.what,
				state: f.state as RecapData['faults'][number]['state'],
				stopping: f.stopping === 1
			})),
		live: run,
		thanks: thanks.length,
		nextTime: nextTimeFrom(run),
		stream
	};
}

export interface RecapRow {
	date: string;
	data: RecapData;
	generatedAt: string;
	generatedBy: string;
	/** The coordinator's own words, '' until they save some. */
	words: string;
	viewers: number | null;
	editedBy: string;
	newsSlug: string;
	publishedAt: string;
}

interface Raw {
	date: string;
	data: string;
	generated_at: string;
	generated_by: string;
	words: string;
	viewers: number | null;
	edited_by: string | null;
	news_slug: string;
	published_at: string | null;
}

function toRow(r: Raw): RecapRow | null {
	const data = readRecapData(r.data);
	return data
		? {
				date: r.date,
				data,
				generatedAt: r.generated_at,
				generatedBy: r.generated_by,
				words: r.words,
				viewers: r.viewers,
				editedBy: r.edited_by ?? '',
				newsSlug: r.news_slug,
				publishedAt: r.published_at ?? ''
			}
		: null;
}

export async function getRecap(db: D1Database, date: string): Promise<RecapRow | null> {
	const r = await db.prepare(`SELECT * FROM sunday_recaps WHERE date = ?`).bind(date).first<Raw>();
	return r ? toRow(r) : null;
}

export async function listRecaps(db: D1Database, limit = 8): Promise<RecapRow[]> {
	const { results } = await db
		.prepare(`SELECT * FROM sunday_recaps ORDER BY date DESC LIMIT ?`)
		.bind(limit)
		.all<Raw>();
	return results.map(toRow).filter((r): r is RecapRow => !!r);
}

/** Past service days with somebody on the rota, newest first. */
export async function recapDays(db: D1Database, today: string, limit = 8): Promise<string[]> {
	const rows = await servicesInRange(db, addDays(today, -180), today);
	const days = rows
		.filter((r) => Object.values(r.slots).some((n) => typeof n === 'string' && n.trim()))
		.map((r) => r.date.slice(0, 10));
	return [...new Set(days)].sort().reverse().slice(0, limit);
}

export async function generateRecap(
	db: D1Database,
	date: string,
	by: string,
	now = new Date(),
	live: LiveRunSource = liveRunFor
): Promise<RecapRow | null> {
	const data = await gatherRecap(db, date, todayIso(now), live);
	if (!data) return null;
	await db
		.prepare(
			`INSERT INTO sunday_recaps (date, data, generated_at, generated_by) VALUES (?, ?, ?, ?)
			 ON CONFLICT (date) DO UPDATE SET data = excluded.data,
				generated_at = excluded.generated_at, generated_by = excluded.generated_by`
		)
		.bind(date, JSON.stringify(data), now.toISOString(), by)
		.run();
	// Build E: one calm line each in the Sunday's crew rooms (once per date, never what the recap
	// says, never any thanks), and how the stream ran, counts only. Never throws.
	await recapLine(db, date, now);
	if (data.stream) await streamDayLine(db, date, streamLine(data.stream), now);
	return getRecap(db, date);
}

/** Monday from 5 am church time: yesterday's date, else null. */
export function recapDue(now: Date, timeZone = CHURCH_TZ): string | null {
	const parts = new Intl.DateTimeFormat('en-US', {
		timeZone,
		weekday: 'short',
		hour: '2-digit',
		hourCycle: 'h23'
	}).formatToParts(now);
	const part = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
	if (part('weekday') !== 'Mon' || Number(part('hour')) < 5) return null;
	return addDays(todayIso(now, timeZone), -1);
}

/** The pull's Monday job: makes yesterday's recap once. Never throws. */
export async function maybeGenerateRecap(db: D1Database, now = new Date()): Promise<boolean> {
	try {
		const date = recapDue(now);
		if (!date || (await getRecap(db, date))) return false;
		return !!(await generateRecap(db, date, 'Monday', now));
	} catch (e) {
		console.error('[recap] monday run failed', (e as Error).message);
		return false;
	}
}

export const RECAP_WORDS_MAX = 4000;

export async function saveRecap(
	db: D1Database,
	date: string,
	v: { words: string; viewers: string },
	by: string,
	now = new Date()
): Promise<{ ok: true } | { ok: false; message: string }> {
	const words = v.words.replace(/\r\n/g, '\n').trim();
	if (words.length > RECAP_WORDS_MAX)
		return { ok: false, message: `Keep the words under ${RECAP_WORDS_MAX} letters.` };
	const typed = v.viewers.trim();
	if (typed && !/^\d{1,6}$/.test(typed))
		return { ok: false, message: 'Type the viewer number as digits, or leave it empty.' };
	const r = await db
		.prepare(
			`UPDATE sunday_recaps SET words = ?, viewers = ?, edited_at = ?, edited_by = ? WHERE date = ?`
		)
		.bind(words, typed ? Number(typed) : null, now.toISOString(), by, date)
		.run();
	if (!r.meta.changes) return { ok: false, message: 'Make the recap first.' };
	await audit(db, by, 'recap.save', { date });
	return { ok: true };
}

/** Publishes the words as a team news item, once. The audience is the news audience. */
export async function publishRecap(
	db: D1Database,
	date: string,
	audience: string,
	title: string,
	by: string,
	now = new Date()
): Promise<{ ok: true; slug: string } | { ok: false; message: string }> {
	const row = await getRecap(db, date);
	if (!row) return { ok: false, message: 'Make the recap first.' };
	if (row.newsSlug) return { ok: false, message: 'This recap is already in Team news.' };
	if (!isAudience(audience)) return { ok: false, message: 'Choose who it is for.' };
	const body = row.words || recapWords(row.data, row.viewers);
	const made = await createAnnouncement(db, title.slice(0, 120), by, now, audience as Audience);
	if (!made.ok) return { ok: false, message: 'The news item could not be made. Try again.' };
	const done = await publishContent(
		db,
		made.doc.id,
		{ title: title.slice(0, 120), body, meta: { audience, pinUntil: null } },
		by,
		'From the Sunday recap',
		now
	);
	if (!done.ok) return { ok: false, message: 'The news item could not be published.' };
	await db
		.prepare(`UPDATE sunday_recaps SET news_slug = ?, published_at = ? WHERE date = ?`)
		.bind(made.doc.slug, now.toISOString(), date)
		.run();
	await audit(db, by, 'recap.publish', { date, audience });
	return { ok: true, slug: made.doc.slug };
}

/** The viewer's own part of recent recaps (they served), newest first. */
export async function myRecaps(
	db: D1Database,
	rota: string,
	limit = 4
): Promise<{ row: RecapRow; part: OwnPart }[]> {
	if (!rota) return [];
	const out: { row: RecapRow; part: OwnPart }[] = [];
	for (const row of await listRecaps(db, 12)) {
		const part = ownPart(row.data, rota, await thanksOn(db, row.date));
		if (part) out.push({ row, part });
		if (out.length === limit) break;
	}
	return out;
}

export async function myRecap(db: D1Database, rota: string, date: string): Promise<OwnPart | null> {
	const row = rota && DAY.test(date) ? await getRecap(db, date) : null;
	return row ? ownPart(row.data, rota, await thanksOn(db, date)) : null;
}
