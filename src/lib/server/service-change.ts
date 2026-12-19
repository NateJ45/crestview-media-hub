// "Change this service" and its undo (docs/REFERENCE.md "Changing a service", migration 0247).
// `callAction` is the only door to the writes; `planChange` is the same reading for the preview, so
// what is shown is what is saved. Templates are service-templates.ts.
//
// Nothing here puts anyone on, takes anyone off, or tells anyone anything: a lower number closes
// empty places only. "From now on" starts at the date named and never reaches an earlier one, and a
// date with its own time, place or number keeps it unless the leader asks for it too. Every change
// keeps what was there (`service_edits`), so it can be undone.
import {
	needOf,
	needOn,
	TYPE_JOB_MAX,
	usualOn,
	type Catalog,
	type ServiceType
} from '#lib/catalog.js';
import { isLeaderTeam } from '#lib/capabilities.js';
import { openSeatsOf, reshape, typeOnDate, type DatedRow } from '#lib/date-changes.js';
import { isDay, repeatNotes } from '#lib/repeat-rule.js';
import {
	clockValue,
	clockWords,
	splitNote,
	stampOf,
	type ChangeDate,
	type ChangePreview
} from '#lib/service-change.js';
import {
	NOT_NEEDED,
	type Action,
	type ActionResult,
	type ServiceChangeAsk,
	type Setup
} from '#lib/rota-types.js';
import { parseSlot } from '#lib/slots.js';
import { historyRow, specialPlace, timesOf } from './av-rota.js';
import { avSeats } from './av-seats-sql.js';
import {
	changeFrom,
	comingSunday,
	history,
	placeProblemFor,
	readCatalog,
	readComingRows,
	SeatChanges,
	type Ctx
} from './catalog.js';
import { getMeta, todayIso } from './db.js';

const ok = (more: Partial<Extract<ActionResult, { ok: true }>> = {}): ActionResult => ({
	ok: true,
	version: 'hub',
	...more
});
const invalid = (message: string): ActionResult => ({ ok: false, reason: 'invalid', message });
export const CHANGED_SINCE =
	'Something changed while you were looking. Check the dates again, then save.';

interface SpecialRow {
	id: string;
	date: string;
	note: string;
	place_id: string;
	place_other: string;
}
interface RepeatWords {
	id: string;
	times: string;
	place_id: string;
	place_other: string;
	counts: string;
}

/** What a change touches besides seats, read the same way before, after and at the undo. */
interface Settings {
	changes: { field: string; from_date: string; value: string }[];
	dated: { on_date: string; field: string; value: string }[];
	needs: { job: string; need: number }[];
	rows: SpecialRow[];
	repeat: RepeatWords | null;
}

/** The whole of one change, kept so it can be undone. */
interface Kept {
	/** A service type's key, or '' for a special service. */
	type: string;
	fields: string[];
	date: string;
	/** The special rows whose words or place it changes. */
	rowIds: string[];
	repeatId: string;
	settings: Settings;
	/** Seats as [slot, row ids]: opened ones go back to not needed, closed ones open again. */
	opened: [string, string[]][];
	closed: [string, string[]][];
}

export interface ChangePlan extends ChangePreview {
	kept: Omit<Kept, 'settings'>;
	seats: SeatChanges;
	write: (c: Ctx) => D1PreparedStatement[];
}
type Draft = Omit<ChangePlan, 'stamp' | 'kept'> & {
	kept: Omit<Kept, 'settings' | 'opened' | 'closed'>;
};

const finish = (p: Draft): ChangePlan => ({
	...p,
	kept: { ...p.kept, opened: [...p.seats.open], closed: [...p.seats.close] },
	stamp: stampOf([p.words, p.dates, p.notes])
});

const sameTime = (a: string, b: string) => (clockValue(a) || a) === (clockValue(b) || b);
const placeWords = (cat: Catalog, id: string, other = '') =>
	other || cat.places.find((p) => p.id === id)?.name || 'no place set';
const jobWords = (cat: Catalog, job: string) => cat.jobs.find((j) => j.key === job)?.name ?? job;
const dayWords = (iso: string) =>
	new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-GB', {
		day: 'numeric',
		month: 'long',
		year: 'numeric',
		timeZone: 'UTC'
	});

/** The numbers asked for, checked; a string says what is wrong. */
function countsOf(
	cat: Catalog,
	counts: Record<string, number> | undefined
): [string, number][] | string {
	const out: [string, number][] = [];
	for (const [key, need] of Object.entries(counts ?? {})) {
		const j = cat.jobs.find((x) => x.key === key);
		if (!j || j.retired || j.dayWide || !isLeaderTeam(j.team))
			return 'That job is not in the list.';
		if (!Number.isInteger(need) || need < 0 || need > TYPE_JOB_MAX)
			return `${j.name} needs 0 to ${TYPE_JOB_MAX} people.`;
		out.push([key, need]);
	}
	return out;
}

/** What a change would do, date by date; a string says why it cannot be made. Writes nothing. */
export async function planChange(
	db: D1Database,
	a: ServiceChangeAsk,
	now = new Date()
): Promise<ChangePlan | string> {
	if (a.scope !== 'date' && a.scope !== 'later') return 'Say which dates.';
	if (!isDay(a.date) || a.date < todayIso(now)) return 'A date that has passed stays as it was.';
	if (a.time !== undefined && !clockWords(a.time)) return 'Set a start time.';
	const cat = await readCatalog(db);
	const counts = countsOf(cat, a.counts);
	if (typeof counts === 'string') return counts;
	if (a.time === undefined && a.place === undefined && a.placeOther === undefined && !counts.length)
		return 'Change something first.';
	const plan = a.id
		? await planSpecial(db, cat, a, counts)
		: await planOrdinary(db, cat, a, counts, now);
	if (typeof plan === 'string') return plan;
	if (!plan.dates.some((d) => d.changes.length)) return 'That is how it is already.';
	return plan;
}

/** A type's time before any change from a date: the first two's are in Setup, around the swap. */
function setupTime(setup: Setup | null, t: ServiceType, on: string): string {
	const id = t.key === 'trad' ? 'Traditional' : t.key === 'cont' ? 'Contemporary' : '';
	const s = id ? setup?.services.find((x) => (x.key ?? x.name) === id) : undefined;
	if (!s) return t.time ?? '';
	return setup?.swapDate && on >= setup.swapDate ? s.after : s.before;
}

/** One ordinary service: its type's time, place and numbers on a Sunday, or from it on. */
async function planOrdinary(
	db: D1Database,
	cat: Catalog,
	a: ServiceChangeAsk,
	counts: [string, number][],
	now: Date
): Promise<ChangePlan | string> {
	const t = cat.types.find((x) => x.key === a.type);
	if (!t || t.retired) return 'That service is not in the hub.';
	const date = comingSunday({ db, at: now.toISOString(), by: '' }, a.date);
	if (!date) return 'Pick a Sunday that is not past.';
	if (a.placeOther) return 'Pick a place from the list.';
	const later = a.scope === 'later';
	let time = '';
	if (a.time !== undefined) {
		const [h, m] = clockValue(a.time).split(':');
		if (Number(h) < 7) return 'A service starts at 7:00 am or later.';
		time = `${Number(h)}:${m}`;
	}
	if (a.place !== undefined) {
		const wrong = placeProblemFor(cat, a.place);
		if (wrong) return wrong;
	}
	const [all, meta] = await Promise.all([readComingRows(db, date), getMeta(db)]);
	const rows = all.filter((r) => (later || r.date === date) && typeOnDate(r, t.key));
	const first = rows.find((r) => r.date === date);
	if (!first) return 'That service is not on this date.';
	const ownOn = (on: string, field: string) =>
		cat.dated?.find((x) => x.date === on && x.type === t.key && x.field === field)?.value;
	const usual = (on: string, field: 'time' | 'place') =>
		usualOn(cat, t.key, field, on) ??
		(field === 'place' ? t.placeId : setupTime(meta?.setup ?? null, t, on));
	const fields = [
		...(time ? [{ field: 'time' as const, to: time }] : []),
		...(a.place !== undefined ? [{ field: 'place' as const, to: a.place }] : [])
	];
	const isSame = (field: 'time' | 'place', x: string, y: string) =>
		field === 'time' ? sameTime(x, y) : x === y;
	const show = (field: 'time' | 'place', v: string) =>
		field === 'time' ? clockWords(v) || 'no time' : placeWords(cat, v);
	const seats = new SeatChanges();
	const dates = rows.map((row): ChangeDate => {
		const here = row.date === date;
		const d: ChangeDate = {
			id: row.id,
			date: row.date,
			label: '',
			changes: [],
			keeps: [],
			stays: []
		};
		for (const { field, to } of fields) {
			const mine = ownOn(row.date, field);
			const was = mine ?? usual(row.date, field);
			if (isSame(field, was, to)) continue;
			if (mine !== undefined && !here && !a.includeChanged)
				d.keeps.push(`${field === 'time' ? 'starts' : 'in'} ${show(field, mine)}`);
			else d.changes.push(`${show(field, was)} to ${show(field, to)}`);
		}
		for (const [job, n] of counts) {
			const have = openSeatsOf(row, t.key, job).length;
			if (have === n) continue;
			if (!here && have !== needOn(cat, t.key, job, row.date) && !a.includeChanged) {
				d.keeps.push(`${have} on ${jobWords(cat, job)}`);
				continue;
			}
			const r = reshape(row, t.key, job, n);
			d.stays.push(...r.stay);
			if (!r.open.length && !r.close.length) continue;
			seats.add(row.id, r);
			d.changes.push(`${jobWords(cat, job)} ${have} to ${have + r.open.length - r.close.length}`);
		}
		return d;
	});
	const planned = later
		? (cat.changes ?? []).filter(
				(x) =>
					x.type === t.key &&
					x.from > date &&
					(fields.some((f) => f.field === x.field) || counts.some(([j]) => x.field === `job:${j}`))
			)
		: [];
	const at = later ? 'from' : 'on';
	const write = (c: Ctx): D1PreparedStatement[] => {
		const out: D1PreparedStatement[] = [];
		for (const { field, to } of fields) {
			// This date's own value goes; later dates' own ones only when the leader said so.
			out.push(
				c.db
					.prepare(
						`DELETE FROM date_changes WHERE type = ?1 AND field = ?2 AND on_date >= ?3
						   AND (?4 = 1 OR on_date = ?3)`
					)
					.bind(t.key, field, date, later && a.includeChanged ? 1 : 0)
			);
			if (later) out.push(...changeFrom(c, t.key, field, date, to));
			else if (!isSame(field, usual(date, field), to))
				out.push(
					c.db
						.prepare(
							`INSERT INTO date_changes (on_date, type, field, value, changed_at, changed_by)
							 VALUES (?1, ?2, ?3, ?4, ?5, ?6)`
						)
						.bind(date, t.key, field, to, c.at, c.by)
				);
			out.push(history(c, 'types', t.key, field, null, `${to}, ${at} ${date}`));
		}
		for (const [job, n] of counts) {
			const field = `job:${job}`;
			if (later)
				out.push(
					// What was usual before the first change, so earlier dates still know it.
					c.db
						.prepare(
							`INSERT INTO service_changes (type, field, from_date, value, changed_at, changed_by)
							 VALUES (?1, ?2, '', ?3, ?4, ?5) ON CONFLICT (type, field, from_date) DO NOTHING`
						)
						.bind(t.key, field, String(needOf(cat.typeJobs, t.key, job)), c.at, c.by),
					...changeFrom(c, t.key, field, date, String(n)),
					c.db
						.prepare(
							`INSERT INTO type_jobs (type, job, need, sort, changed_at, changed_by)
							 VALUES (?1, ?2, ?3,
							   (SELECT ifnull(max(sort), -1) + 1 FROM type_jobs WHERE type = ?1), ?4, ?5)
							 ON CONFLICT (type, job) DO UPDATE SET need = ?3, changed_at = ?4,
							   changed_by = ?5`
						)
						.bind(t.key, job, n, c.at, c.by)
				);
			const was = String(openSeatsOf(first, t.key, job).length);
			out.push(history(c, 'types', t.key, field, was, `${n}, ${at} ${date}`));
		}
		// An open "Service" sheet in Rota setup saves on the version it read.
		out.push(
			c.db
				.prepare(
					`UPDATE service_types SET version = version + 1, changed_at = ?1, changed_by = ?2
					 WHERE key = ?3`
				)
				.bind(c.at, c.by, t.key)
		);
		return out;
	};
	return finish({
		words: [
			...fields.map(({ field, to }) =>
				field === 'time' ? `Starts at ${show(field, to)}` : `Place: ${show(field, to)}`
			),
			...counts.map(([job, n]) => `${jobWords(cat, job)}: ${n}`)
		],
		dates,
		notes: [...new Set(planned.map((x) => x.from))].map(
			(from) => `A change already set from ${dayWords(from)} is replaced by this one.`
		),
		seats,
		write,
		kept: {
			type: t.key,
			fields: [...fields.map((f) => f.field as string), ...counts.map(([j]) => `job:${j}`)],
			date,
			rowIds: [],
			repeatId: ''
		}
	});
}

/** The service whose jobs a special has; '' when it has more than one's. */
export function specialPart(slots: Record<string, string | undefined>): string {
	const parts = new Set(
		Object.entries(slots)
			.filter(([, who]) => who !== undefined && who !== NOT_NEEDED)
			.map(([slot]) => parseSlot(slot)?.part ?? 'day')
			.filter((p) => p !== 'day')
	);
	return parts.size === 1 ? [...parts][0] : parts.size ? '' : 'trad';
}

/** One special service, or that one and the later dates of the repeat it belongs to. */
async function planSpecial(
	db: D1Database,
	cat: Catalog,
	a: ServiceChangeAsk,
	counts: [string, number][]
): Promise<ChangePlan | string> {
	const COLS = `d.service_id AS id, d.date, d.note, d.place_id, d.place_other`;
	const [row, repeat] = await Promise.all([
		db
			.prepare(
				`SELECT ${COLS} FROM av_sundays d
				 WHERE d.service_id = ?1 AND d.date = ?2 AND d.special = 1 AND d.archived_at IS NULL`
			)
			.bind(a.id, a.date)
			.first<SpecialRow>(),
		db
			.prepare(
				`SELECT r.id, r.name, r.times, r.place_id, r.place_other, r.counts FROM repeats r
				 JOIN repeat_dates x ON x.repeat_id = r.id
				 WHERE x.service_id = ?1 AND r.stopped_at IS NULL`
			)
			.bind(a.id)
			.first<RepeatWords & { name: string }>()
	]);
	if (!row) return 'That service is not on this date.';
	const later = a.scope === 'later';
	if (later && !repeat) return 'This service is on one date only, so change just this date.';
	const place =
		a.place === undefined && a.placeOther === undefined ? null : await specialPlace(db, a);
	if (typeof place === 'string') return place;
	const rows = later
		? (
				await db
					.prepare(
						`SELECT ${COLS} FROM av_sundays d JOIN repeat_dates x ON x.service_id = d.service_id
						 WHERE x.repeat_id = ?1 AND d.date >= ?2 AND d.archived_at IS NULL
						 ORDER BY d.date, d.service_id`
					)
					.bind(repeat!.id, a.date)
					.all<SpecialRow>()
			).results
		: [row];
	const usualNotes = repeat ? repeatNotes(repeat.name, repeat.times) : [];
	const many = usualNotes.length > 1;
	const time = a.time === undefined ? '' : clockWords(a.time);
	if (time && later && many && !usualNotes.includes(row.note))
		return 'This date has a time of its own, so the hub cannot tell which time to change on the others. Start from a later date.';
	const usualCounts = repeat ? (JSON.parse(repeat.counts) as Record<string, number>) : {};
	const [seatRows, others] = await Promise.all([
		db
			.prepare(
				`SELECT service_id AS id, slot, person FROM assignments
				 WHERE service_id IN (SELECT value FROM json_each(?1)) AND ${avSeats()}`
			)
			.bind(JSON.stringify(rows.map((r) => r.id)))
			.all<{ id: string; slot: string; person: string }>(),
		// Every service of these dates, so a new time never makes two with the same words.
		db
			.prepare(
				`SELECT service_id AS id, date, note FROM av_sundays
				 WHERE archived_at IS NULL AND date IN (SELECT value FROM json_each(?1))`
			)
			.bind(JSON.stringify(rows.map((r) => r.date)))
			.all<{ id: string; date: string; note: string }>()
	]);
	const slots = new Map<string, Record<string, string>>();
	for (const s of seatRows.results) slots.set(s.id, { ...slots.get(s.id), [s.slot]: s.person });
	const seats = new SeatChanges();
	const moved: { row: SpecialRow; note: string; place: { id: string; other: string } }[] = [];
	const dates: ChangeDate[] = [];
	for (const r of rows) {
		const here = r.id === row.id;
		const mayTake = (own: boolean) => here || !own || !!a.includeChanged;
		const d: ChangeDate = {
			id: r.id,
			date: r.date,
			label: r.note,
			changes: [],
			keeps: [],
			stays: []
		};
		let note = r.note;
		const was = splitNote(r.note);
		// Of several times a day, only the one being changed.
		if (time && (!many || here || r.note === row.note) && !sameTime(was.time, time)) {
			const shown = was.time ? clockWords(was.time) : 'no time';
			if (!mayTake(!!repeat && !usualNotes.includes(r.note)))
				d.keeps.push(was.time ? `starts ${shown}` : shown);
			else {
				note = `${was.name}, ${time}`;
				const twin = note.toLowerCase();
				if (
					others.results.some(
						(o) => o.id !== r.id && o.date === r.date && o.note.toLowerCase() === twin
					)
				)
					return `There is already a service called "${note}" on ${dayWords(r.date)}.`;
				d.changes.push(`${shown} to ${time}`);
			}
		}
		let to = { id: r.place_id, other: r.place_other };
		if (place && (place.id !== r.place_id || place.other !== r.place_other)) {
			const own =
				!!repeat && (r.place_id !== repeat.place_id || r.place_other !== repeat.place_other);
			const shown =
				r.place_id || r.place_other ? placeWords(cat, r.place_id, r.place_other) : 'usual place';
			if (!mayTake(own)) d.keeps.push(`in ${shown}`);
			else {
				to = place;
				d.changes.push(
					`${shown} to ${place.id || place.other ? placeWords(cat, place.id, place.other) : 'usual place'}`
				);
			}
		}
		if (note !== r.note || to.id !== r.place_id || to.other !== r.place_other)
			moved.push({ row: r, note, place: to });
		const part = specialPart(slots.get(r.id) ?? {});
		if (counts.length && !part) {
			if (here)
				return 'This service has the jobs of more than one service, so change its places on Teams.';
			d.keeps.push('its own places');
		}
		const dated: DatedRow = { date: r.date, slots: slots.get(r.id) ?? {} };
		for (const [job, n] of part ? counts : []) {
			const have = openSeatsOf(dated, part, job).length;
			if (have === n) continue;
			if (!mayTake(!!repeat && have !== (usualCounts[job] ?? 0))) {
				d.keeps.push(`${have} on ${jobWords(cat, job)}`);
				continue;
			}
			const x = reshape(dated, part, job, n);
			d.stays.push(...x.stay);
			if (!x.open.length && !x.close.length) continue;
			seats.add(r.id, x);
			d.changes.push(`${jobWords(cat, job)} ${have} to ${have + x.open.length - x.close.length}`);
		}
		dates.push(d);
	}
	const oldTime = splitNote(row.note).time;
	const newTimes = !repeat
		? ''
		: many
			? timesOf(repeat.times)
					.map((x) => (time && sameTime(x, oldTime) ? time : x))
					.join(', ')
			: time || repeat.times;
	const write = (c: Ctx): D1PreparedStatement[] => [
		...moved.flatMap((m) =>
			moveRow(c, m.row, {
				...m.row,
				note: m.note,
				place_id: m.place.id,
				place_other: m.place.other
			})
		),
		...(later
			? [
					writeRepeat(c, {
						id: repeat!.id,
						times: newTimes,
						place_id: place ? place.id : repeat!.place_id,
						place_other: place ? place.other : repeat!.place_other,
						counts: JSON.stringify({ ...usualCounts, ...Object.fromEntries(counts) })
					})
				]
			: [])
	];
	return finish({
		words: [
			...(time ? [`Starts at ${time}`] : []),
			...(place
				? [
						`Place: ${place.id || place.other ? placeWords(cat, place.id, place.other) : 'the usual one'}`
					]
				: []),
			...counts.map(([job, n]) => `${jobWords(cat, job)}: ${n}`)
		],
		dates,
		notes: [],
		seats,
		write,
		kept: {
			type: '',
			fields: [],
			date: a.date,
			rowIds: moved.map((m) => m.row.id),
			repeatId: later ? repeat!.id : ''
		}
	});
}

/** A special row's new words and place, with its history. The leaders' draft finds its dates by
 *  their words, so new words are written there too. */
function moveRow(c: Ctx, was: SpecialRow, is: SpecialRow): D1PreparedStatement[] {
	const av = { ...c, today: '' };
	const placeOf = (r: SpecialRow) => r.place_id || r.place_other;
	return [
		c.db
			.prepare(
				`UPDATE av_sundays SET note = ?2, place_id = ?3, place_other = ?4, version = version + 1,
				   changed_at = ?5, changed_by = ?6 WHERE service_id = ?1 AND archived_at IS NULL`
			)
			.bind(is.id, is.note, is.place_id, is.place_other, c.at, c.by),
		...(was.note === is.note
			? []
			: [
					c.db
						.prepare(`UPDATE av_draft SET note = ?3 WHERE date = ?1 AND note = ?2`)
						.bind(is.date, was.note, is.note),
					historyRow(av, 'sundays', is.id, 'note', was.note, is.note)
				]),
		...(placeOf(was) === placeOf(is)
			? []
			: [historyRow(av, 'sundays', is.id, 'place', placeOf(was), placeOf(is))])
	];
}

const writeRepeat = (c: Ctx, r: RepeatWords) =>
	c.db
		.prepare(
			`UPDATE repeats SET times = ?2, place_id = ?3, place_other = ?4, counts = ?5,
			   version = version + 1, changed_at = ?6, changed_by = ?7 WHERE id = ?1`
		)
		.bind(r.id, r.times, r.place_id, r.place_other, r.counts, c.at, c.by);

const IN_FIELDS = `field IN (SELECT value FROM json_each(?2))`;
const jobsOf = (fields: string[]) =>
	fields.filter((f) => f.startsWith('job:')).map((f) => f.slice(4));

async function settingsOf(db: D1Database, k: Omit<Kept, 'settings'>): Promise<Settings> {
	const fields = JSON.stringify(k.fields);
	const [changes, dated, needs, rows, repeat] = await Promise.all([
		db
			.prepare(
				`SELECT field, from_date, value FROM service_changes WHERE type = ?1 AND ${IN_FIELDS}
				 ORDER BY field, from_date`
			)
			.bind(k.type, fields)
			.all<Settings['changes'][number]>(),
		db
			.prepare(
				`SELECT on_date, field, value FROM date_changes WHERE type = ?1 AND ${IN_FIELDS}
				   AND on_date >= ?3 ORDER BY on_date, field`
			)
			.bind(k.type, fields, k.date)
			.all<Settings['dated'][number]>(),
		db
			.prepare(
				`SELECT job, need FROM type_jobs WHERE type = ?1
				   AND job IN (SELECT value FROM json_each(?2)) ORDER BY job`
			)
			.bind(k.type, JSON.stringify(jobsOf(k.fields)))
			.all<Settings['needs'][number]>(),
		db
			.prepare(
				`SELECT service_id AS id, date, note, place_id, place_other FROM av_sundays
				 WHERE archived_at IS NULL AND service_id IN (SELECT value FROM json_each(?1))
				 ORDER BY service_id`
			)
			.bind(JSON.stringify(k.rowIds))
			.all<SpecialRow>(),
		k.repeatId
			? db
					.prepare(
						`SELECT id, times, place_id, place_other, counts FROM repeats
						 WHERE id = ?1 AND stopped_at IS NULL`
					)
					.bind(k.repeatId)
					.first<RepeatWords>()
			: null
	]);
	return {
		changes: changes.results,
		dated: dated.results,
		needs: needs.results,
		rows: rows.results,
		repeat
	};
}

export async function changeService(
	c: Ctx,
	a: Extract<Action, { action: 'changeService' }>
): Promise<ActionResult> {
	const plan = await planChange(c.db, a, new Date(c.at));
	if (typeof plan === 'string') return invalid(plan);
	if (a.stamp !== plan.stamp) return { ok: false, reason: 'stale', message: CHANGED_SINCE };
	const kept: Kept = { ...plan.kept, settings: await settingsOf(c.db, plan.kept) };
	const [logged] = await c.db.batch([
		c.db
			.prepare(
				`INSERT INTO service_edits (at, who, on_date, type, service_id, scope, words, was)
				 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)`
			)
			.bind(
				c.at,
				c.by,
				a.date,
				plan.kept.type,
				a.id,
				a.scope,
				JSON.stringify(plan.words),
				JSON.stringify(kept)
			),
		...plan.write(c),
		...plan.seats.statements(c)
	]);
	const id = Number(logged.meta.last_row_id);
	await c.db
		.prepare(`UPDATE service_edits SET became = ?2 WHERE id = ?1`)
		.bind(id, JSON.stringify(await settingsOf(c.db, plan.kept)))
		.run();
	return ok({ undo: id });
}

/**
 * Put a change back. Refused once its first date has passed, or when the same thing has been changed
 * again since. Places it opened close only while nobody is on them.
 */
export async function undoServiceChange(c: Ctx, id: number): Promise<ActionResult> {
	const row = await c.db
		.prepare(`SELECT on_date, was, became, undone_at FROM service_edits WHERE id = ?1`)
		.bind(id)
		.first<{ on_date: string; was: string; became: string; undone_at: string | null }>();
	if (!row?.became)
		return { ok: false, reason: 'not_found', message: 'That change is not here to undo.' };
	if (row.undone_at) return invalid('That change is already undone.');
	if (row.on_date < todayIso(new Date(c.at)))
		return invalid('Its first date has passed, so it stays. Make a new change instead.');
	const kept = JSON.parse(row.was) as Kept;
	const now = await settingsOf(c.db, kept);
	if (JSON.stringify(now) !== row.became)
		return invalid('It has been changed again since, so it was not undone.');
	const was = kept.settings;
	const back = new SeatChanges();
	for (const [slot, ids] of kept.opened) back.close.set(slot, ids);
	for (const [slot, ids] of kept.closed) back.open.set(slot, ids);
	const fields = JSON.stringify(kept.fields);
	const type = kept.type;
	await c.db.batch([
		c.db
			.prepare(`UPDATE service_edits SET undone_at = ?2, undone_by = ?3 WHERE id = ?1`)
			.bind(id, c.at, c.by),
		...(type
			? [
					c.db
						.prepare(`DELETE FROM service_changes WHERE type = ?1 AND ${IN_FIELDS}`)
						.bind(type, fields),
					c.db
						.prepare(`DELETE FROM date_changes WHERE type = ?1 AND ${IN_FIELDS} AND on_date >= ?3`)
						.bind(type, fields, kept.date),
					...was.changes.map((x) =>
						c.db
							.prepare(
								`INSERT INTO service_changes (type, field, from_date, value, changed_at, changed_by)
								 VALUES (?1, ?2, ?3, ?4, ?5, ?6)`
							)
							.bind(type, x.field, x.from_date, x.value, c.at, c.by)
					),
					...was.dated.map((x) =>
						c.db
							.prepare(
								`INSERT INTO date_changes (on_date, type, field, value, changed_at, changed_by)
								 VALUES (?1, ?2, ?3, ?4, ?5, ?6)`
							)
							.bind(x.on_date, type, x.field, x.value, c.at, c.by)
					),
					...jobsOf(kept.fields).map((job) =>
						c.db
							.prepare(
								`UPDATE type_jobs SET need = ?3, changed_at = ?4, changed_by = ?5
								 WHERE type = ?1 AND job = ?2`
							)
							.bind(type, job, was.needs.find((x) => x.job === job)?.need ?? 0, c.at, c.by)
					),
					c.db
						.prepare(
							`UPDATE service_types SET version = version + 1, changed_at = ?1, changed_by = ?2
							 WHERE key = ?3`
						)
						.bind(c.at, c.by, type),
					history(c, 'types', type, 'undone', null, kept.date)
				]
			: []),
		...was.rows.flatMap((r) =>
			moveRow(
				c,
				now.rows.find((x) => x.id === r.id)!,
				r
			)
		),
		...(was.repeat ? [writeRepeat(c, was.repeat)] : []),
		...back.statements(c)
	]);
	const held = await stillHeld(c.db, kept.opened);
	return ok({
		message: held
			? `Undone. ${held === 1 ? 'One place stays' : `${held} places stay`} open, with someone on ${held === 1 ? 'it' : 'them'}.`
			: 'Undone.'
	});
}

/** How many of these seats someone is on. */
async function stillHeld(db: D1Database, seats: [string, string[]][]): Promise<number> {
	if (!seats.length) return 0;
	const keys = seats.flatMap(([slot, ids]) => ids.map((id) => `${id}|${slot}`));
	const r = await db
		.prepare(
			`SELECT count(*) AS n FROM assignments WHERE person NOT IN ('', '—')
			   AND service_id || '|' || slot IN (SELECT value FROM json_each(?1))`
		)
		.bind(JSON.stringify(keys))
		.first<{ n: number }>();
	return r?.n ?? 0;
}
