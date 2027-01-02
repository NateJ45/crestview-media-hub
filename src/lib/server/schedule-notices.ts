// Schedule changes and new Sundays, found by comparing the copy in D1 with a new snapshot.
// Runs ONLY inside the pull (sync.ts), never on a page or public request. The rows go in the
// app-owned `notifications` table: words about the reader's own jobs only, never another
// name. It must never slow or break the pull: `recordScheduleNotices` never throws, a run is
// capped, and rows older than 90 days are pruned. docs/REFERENCE.md "Notifications".
import { serviceName } from '#lib/catalog.js';
import { partOf, partWords } from '#lib/part-words.js';
import type { Service, Setup, Snapshot } from '#lib/rota-types.js';
import { quietBefore } from '#lib/service-acts.js';
import { shortDay } from '#lib/search/dates.js';
import { JOBS, serviceTime, type ServiceName } from '#lib/team.js';
import { placeOn } from '#lib/service-words.js';
import { isSlotKey } from '#lib/slots.js';
import { byDesk } from '#lib/team-pick.js';
import { addDays, todayIso } from './db.js';
import { recentActs } from './service-acts.js';

/** The most rows one pull may write, and the most for one person. */
export const RUN_CAP = 200;
export const PERSON_CAP = 10;
export const KEEP_DAYS = 90;
/** The team-wide "person" of a new-Sundays row. */
export const EVERYONE = '*';

/**
 * The new special service line, per team (TEAM-AUDIENCES-PLAN slice 2). Not written since
 * 2026-12-19 (a new service tells nobody); kept to read the rows already stored. Stored with the AV
 * words (open-job offers are AV only); `noticeDetailFor` swaps them for a Creative-only reader
 * when For you reads the row.
 */
export const NEW_SERVICE_AV = 'It is on the rota now. Open jobs show on Home.';
export const NEW_SERVICE_CREATIVE =
	'It is on the rota now. If you are on Photo or Video, it shows on Home.';

/** A team-wide row's detail in the reader's team's words. Only the AV open-jobs line changes. */
export function noticeDetailFor(detail: string, team: 'av' | 'creative'): string {
	return byDesk(team, {
		av: detail,
		creative: detail === NEW_SERVICE_AV ? NEW_SERVICE_CREATIVE : detail
	});
}

export interface NoticeRow {
	person: string;
	kind: 'sunday' | 'service';
	date: string;
	ref: string;
	title: string;
	detail: string;
	/** What changed, in a form that is the same if the same change is seen twice. */
	change: string;
}

export interface RotaSide {
	services: Service[];
	setup: Setup | null;
}

/**
 * A short opaque id (FNV-1a, two seeds): the same change on the same hour gives the same id,
 * and a rota name never ends up in a link.
 */
export function rowId(parts: string[]): string {
	const text = parts.join('|');
	return [0x811c9dc5, 0x01000193]
		.map((seed) => {
			let h = seed;
			for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
			return (h >>> 0).toString(16).padStart(8, '0');
		})
		.join('');
}

/** "Sun 29 Nov, Sun 6 Dec and 3 more" */
function dayList(dates: string[], max = 4): string {
	const days = dates.map(shortDay);
	if (days.length <= max) {
		return days.length < 2 ? days.join('') : `${days.slice(0, -1).join(', ')} and ${days.at(-1)}`;
	}
	return `${days.slice(0, max).join(', ')} and ${days.length - max} more`;
}

/** A part without the day away in it: "tradSound+away" is "tradSound", "away" is "". */
const jobsIn = (part: string) =>
	part
		.split('+')
		.filter((k) => k !== 'away')
		.join('+');

/** What they had before. A job that moved is named even on a day they are away. */
function wasWords(was: string, now: string, date: string, place?: string): string {
	const jobs = jobsIn(was);
	return partWords(jobs && jobs !== jobsIn(now) ? jobs : was, date, place);
}

/** Pure: the rows a change from `prev` to `next` deserves. No rows without a previous copy. */
export function scheduleNotices(prev: RotaSide, next: Snapshot, today: string): NoticeRow[] {
	if (!prev.services.length) return [];
	const before = new Map(prev.services.map((s) => [s.id, s]));
	const after = new Map(next.services.map((s) => [s.id, s]));
	const added = next.services.filter((s) => s.date >= today && !before.has(s.id));
	const people = next.people.map((p) => p.rota).filter(Boolean);
	const out: NoticeRow[] = [];

	// New Sundays: one team-wide item. A special service tells nobody (2026-12-19): making, copying
	// or repeating one is a leader's work, and its open places show on My Schedule by themselves.
	const newDates = new Set(prev.services.map((s) => s.date));
	const sundays = [
		...new Set(added.filter((s) => !s.special && !newDates.has(s.date)).map((s) => s.date))
	].sort();
	if (sundays.length) {
		out.push({
			person: EVERYONE,
			kind: 'service',
			date: sundays.at(-1)!,
			ref: `new:${sundays[0]}`,
			title:
				sundays.length === 1
					? `New Sunday on the schedule: ${shortDay(sundays[0])}`
					: `${sundays.length} new Sundays on the schedule`,
			detail: `${dayList(sundays)}.`,
			change: `${sundays.length}:${sundays.at(-1)}`
		});
	}

	const ids = [...new Set([...before.keys(), ...after.keys()])].sort();
	const addedIds = new Set(added.map((s) => s.id));
	for (const person of people) {
		const mine: NoticeRow[] = [];
		const onNew: { date: string; ref: string; part: string; place?: string }[] = [];
		const timeMoves = new Map<
			string,
			{ date: string; ref: string; count: number; service: string; was: string; now: string }
		>();
		for (const id of ids) {
			const a = before.get(id);
			const b = after.get(id);
			const date = (b ?? a)!.date;
			if (date < today) continue;
			const was = partOf(a, person);
			const now = partOf(b, person);
			if (addedIds.has(id)) {
				if (now && now !== 'away') onNew.push({ date, ref: id, part: now, place: placeOn(b) });
				continue;
			}
			if (was !== now) {
				const place = placeOn(b ?? a);
				const words = partWords(now, date, place);
				// Marking yourself away on a day you had nothing is not news.
				if (!was && now === 'away') continue;
				if (was === 'away' && !now) continue;
				mine.push({
					person,
					kind: 'sunday',
					date,
					ref: id,
					title: !now
						? `${shortDay(date)}: you are off the schedule`
						: !was
							? `${shortDay(date)}: you are now ${words === 'away' ? 'marked away' : `on ${words}`}`
							: `${shortDay(date)} changed: now ${words === 'away' ? 'marked away' : words}`,
					detail: was ? `Was ${wasWords(was, now, date, place)}.` : 'New on your schedule.',
					change: `${was}>${now}`
				});
				continue;
			}
			if (!a || !b) continue;
			// Same jobs: did the time of a service they are in move?
			const services = new Set(
				now
					.split('+')
					.filter(isSlotKey)
					.map((k) => JOBS[k].service)
					.filter((s): s is ServiceName => s !== 'Both services')
			);
			for (const service of services) {
				const t0 = serviceTime(prev.setup, service, date, a.special);
				const t1 = serviceTime(next.setup, service, date, b.special);
				if (!t0 || !t1 || t0 === t1) continue;
				const k = `${service}|${t0}|${t1}`;
				const m = timeMoves.get(k);
				if (m) m.count++;
				else timeMoves.set(k, { date, ref: id, count: 1, service, was: t0, now: t1 });
			}
		}
		for (const m of timeMoves.values()) {
			mine.push({
				person,
				kind: 'sunday',
				date: m.date,
				ref: m.ref,
				title: `${serviceName(m.service)} now starts at ${m.now}`,
				detail:
					m.count > 1
						? `Was ${m.was}. This changes ${m.count} of your Sundays, from ${shortDay(m.date)}.`
						: `Was ${m.was}, on ${shortDay(m.date)}.`,
				change: `time:${m.service}:${m.was}>${m.now}`
			});
		}
		if (onNew.length === 1) {
			const [o] = onNew;
			mine.push({
				person,
				kind: 'sunday',
				date: o.date,
				ref: o.ref,
				title: `${shortDay(o.date)}: you are now on ${partWords(o.part, o.date, o.place)}`,
				detail: 'New on your schedule.',
				change: `new:${o.part}`
			});
		} else if (onNew.length) {
			mine.push({
				person,
				kind: 'sunday',
				date: onNew.at(-1)!.date,
				ref: onNew[0].ref,
				title: `You are on ${onNew.length} new Sundays`,
				detail: `${dayList(onNew.map((o) => o.date))}. See Schedule.`,
				change: `new:${onNew.length}:${onNew.at(-1)!.date}`
			});
		}
		out.push(...mine.sort((x, y) => x.date.localeCompare(y.date)).slice(0, PERSON_CAP));
	}
	return out.slice(0, RUN_CAP);
}

/** Lines stored before 2027-01-02 say "rota". */
const OFF = /: you are off the (schedule|rota)$/;
const AWAY = /(: you are now |changed: now )marked away$/;
const ON = /(: you are now on |changed: now )(.+)$/;
const SEVERAL = /^You are on \d+ new Sundays$/;

/**
 * A stored "now marked away" line, for somebody who holds a job on that service all the same: a
 * leader put them on it, so the line names the job as any other does. Null when it stands: they
 * hold nothing, or the day away is the only thing that changed. Only the words change here; which
 * lines are shown or sent is settled in `stillTrue`, on the stored words.
 */
function jobInstead(
	r: { date: string; title: string; detail: string },
	row: Service | undefined,
	person: string
): { title: string; detail: string } | null {
	if (!row || !AWAY.test(r.title)) return null;
	const words = partWords(jobsIn(partOf(row, person)), row.date, placeOn(row));
	if (!words || r.detail === `Was ${words}.`) return null;
	const had = r.detail.startsWith('Was ') && r.detail !== 'Was away.';
	return had
		? { title: r.title.replace(AWAY, `$1${words}`), detail: r.detail }
		: { title: `${shortDay(r.date)}: you are now on ${words}`, detail: 'New on your schedule.' };
}

/**
 * The stored words that still hold, oldest first. A row says how things stood when it was written,
 * and a leader's clear or delete takes a place back without a row of its own (`quietBefore`), so
 * nothing may show or send one before asking the rota again: "you are now on Sound" beside "you
 * have no job" was a real email (2026-12-20). Only the latest word per service counts, and the job
 * it names is the one they hold now, on a day they are away too (`jobInstead`). Rows about a start
 * time pass through.
 */
export function stillTrue<T extends { ref: string; date: string; title: string; detail: string }>(
	rows: readonly T[],
	services: readonly Service[],
	person: string
): T[] {
	const byId = new Map(services.map((s) => [s.id, s]));
	const says = (t: string) => OFF.test(t) || ON.test(t);
	const last = new Map(rows.filter((r) => says(r.title)).map((r) => [r.ref, r]));
	return rows.flatMap((r) => {
		if (SEVERAL.test(r.title)) {
			const on = services.some((s) => {
				const part = s.date === r.date ? partOf(s, person) : '';
				return part && part !== 'away';
			});
			return on ? [r] : [];
		}
		const row = byId.get(r.ref);
		if (!says(r.title)) return [{ ...r, ...jobInstead(r, row, person) }];
		if (!row || last.get(r.ref) !== r) return [];
		const words = partWords(partOf(row, person), row.date, placeOn(row));
		if (OFF.test(r.title)) return words ? [] : [r];
		if (AWAY.test(r.title))
			return words === 'away' ? [{ ...r, ...jobInstead(r, row, person) }] : [];
		if (!words || words === 'away') return [];
		return [{ ...r, title: r.title.replace(ON, (_, lead: string) => lead + words) }];
	});
}

/**
 * A burst of edits that ends where it began, such as putting somebody on and pressing Undo: nothing
 * has changed for them, so there is nothing to write to them about. Their first line says how it
 * was ("New on your schedule.", "Was Sound."); any word about a time is its own news. So is a day
 * marked away in between: they said they can't, and a leader who puts them back has to tell them.
 */
export function backAsItWas(
	rows: readonly { ref: string; title: string; detail: string }[],
	services: readonly Service[],
	person: string
): boolean {
	return rows.every((r) => {
		if (AWAY.test(r.title) || (!OFF.test(r.title) && !ON.test(r.title))) return false;
		const row = services.find((s) => s.id === r.ref);
		const before = rows.find((x) => x.ref === r.ref)!.detail;
		const now = row ? partWords(partOf(row, person), row.date, placeOn(row)) : '';
		return before === (now ? `Was ${now}.` : 'New on your schedule.');
	});
}

/** A pull this long after a leader's press is about something else. */
const RECORDED_MINUTES = 30;

/**
 * Without the changes a leader's recording made: writing down somebody's "I can't make it", or
 * undoing that, never messages the person whose answer it is (recorded-answers.ts).
 */
async function withoutRecorded(db: D1Database, rows: NoticeRow[], now: Date): Promise<NoticeRow[]> {
	if (!rows.some((r) => r.kind === 'sunday')) return rows;
	const since = new Date(now.getTime() - RECORDED_MINUTES * 60_000).toISOString();
	const { results } = await db
		.prepare(
			`SELECT person, service_id AS id, slot, returned_at AS back FROM declines
			 WHERE recorded_by IS NOT NULL AND (at >= ?1 OR returned_at >= ?1)`
		)
		.bind(since)
		.all<{ person: string; id: string; slot: string; back: string | null }>();
	if (!results.length) return rows;
	return rows.filter((r) => {
		const [was, is] = r.change.split('>').map((v) => v.split('+'));
		if (!is) return true;
		// Off it because of the recording, or back on it because of its Undo.
		return !results.some(
			(d) =>
				d.person === r.person &&
				d.id === r.ref &&
				(d.back
					? is.includes(d.slot) && !was.includes(d.slot)
					: was.includes(d.slot) && !is.includes(d.slot))
		);
	});
}

/**
 * Without what a person did themself: their own "I can't make it" is no news to them (Nathan,
 * 2026-12-20). Only the places they gave back are taken out, so a change a leader made in the same
 * copy is still told. A press is spent once they were told of that service again: a leader who put
 * them back and takes them off later is news.
 */
async function withoutOwnPress(db: D1Database, rows: NoticeRow[], now: Date): Promise<NoticeRow[]> {
	if (!rows.some((r) => r.kind === 'sunday')) return rows;
	const since = new Date(now.getTime() - RECORDED_MINUTES * 60_000).toISOString();
	const { results } = await db
		.prepare(
			`SELECT d.person, d.service_id AS id, d.slot FROM declines d
			 WHERE d.recorded_by IS NULL AND d.returned_at IS NULL AND d.at >= ?1
			   AND NOT EXISTS (SELECT 1 FROM notifications n
			     WHERE n.person = d.person AND n.ref = d.service_id AND n.created_at > d.at)`
		)
		.bind(since)
		.all<{ person: string; id: string; slot: string }>();
	if (!results.length) return rows;
	return rows.filter((r) => {
		const [was, is] = r.change.split('>').map((v) => v.split('+'));
		if (!is) return true;
		const gave = results.filter((d) => d.person === r.person && d.id === r.ref).map((d) => d.slot);
		if (!gave.some((k) => was.includes(k) && !is.includes(k))) return true;
		// The press marks them away too, so that word is theirs as well.
		const rest = (part: string[]) =>
			part.filter((k) => k !== 'away' && !gave.includes(k)).join('+');
		return rest(was) !== rest(is);
	});
}

/**
 * Write the rows for one pull and prune old ones. NEVER throws: a failure is logged and the
 * pull carries on. `before` null = no previous copy (the first sync): nothing is written.
 */
export async function recordScheduleNotices(
	db: D1Database,
	before: RotaSide | null,
	next: Snapshot,
	now = new Date()
): Promise<number> {
	try {
		const at = now.toISOString();
		// A leader who clears or deletes a service tells people themself, so neither is news.
		const was = before && {
			...before,
			services: quietBefore(before.services, next.services, await recentActs(db, now))
		};
		const rows = was
			? await withoutOwnPress(
					db,
					await withoutRecorded(db, scheduleNotices(was, next, todayIso(now)), now),
					now
				)
			: [];
		// The same change seen twice (two pulls at once) is stored once: when it is already the last
		// word on that service, within the hour. After another word it is news again: taken off, put
		// back with Undo and taken off for good is three lines, and the third is the one that holds.
		const hour = new Date(now.getTime() - 3_600_000).toISOString();
		const statements = rows.map((r) =>
			db
				.prepare(
					`INSERT OR IGNORE INTO notifications (id, person, kind, date, ref, title, detail, created_at)
					 SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8 WHERE NOT EXISTS (
					   SELECT 1 FROM notifications n
					   WHERE n.person = ?2 AND n.kind = ?3 AND n.ref = ?5 AND n.title = ?6 AND n.detail = ?7
					     AND n.created_at >= ?9 AND NOT EXISTS (
					       SELECT 1 FROM notifications m WHERE m.person = n.person AND m.kind = n.kind
					         AND m.ref = n.ref AND m.created_at > n.created_at))`
				)
				.bind(
					rowId([r.person, r.kind, r.ref, r.change, at]),
					r.person,
					r.kind,
					r.date,
					r.ref,
					r.title,
					r.detail,
					at,
					hour
				)
		);
		const old = addDays(at.slice(0, 10), -KEEP_DAYS);
		await db.batch([
			...statements,
			db.prepare(`DELETE FROM notifications WHERE created_at < ?`).bind(old),
			db.prepare(`DELETE FROM notification_reads WHERE at < ?`).bind(old)
		]);
		return rows.length;
	} catch (e) {
		console.error('schedule notices failed', e);
		return 0;
	}
}
