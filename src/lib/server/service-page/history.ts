// History of a date's people and times (docs/REFERENCE.md "Service page"), beside the order's own
// history. Reads what the writes already record: `av_history`, `service_history` (Photo, Video and
// "be there by" times), `band_history` and the services' own changes. It sends nothing and touches
// no order, so it never sets off an order alert or "Seen it".
//
// Each team's lines go only to that team's leaders, who already see its rota. Days away are never
// read. Someone who came off a place themselves reads "Sam came off Sound", whoever asks: not that
// they said no, and not who pressed it. The band's history keeps no names, so its lines have none.
// An answer a leader wrote down (recorded-answers.ts) is the one line that says who answered what,
// and who recorded it.
import { can, type AnyRole } from '#lib/capabilities.js';
import { catalog, serviceIdOf, serviceName } from '#lib/catalog.js';
import { SLOT_INFO } from '#lib/admin-info.js';
import { slotTeam } from '#lib/rota-teams.js';
import { NOT_NEEDED } from '#lib/rota-types.js';
import { clockWords } from '#lib/service-change.js';
import type { DayHistory, HistoryLine } from '#lib/service-make.js';
import { callTimeWords } from '#lib/service-times.js';
import { isSlotKey, parseSlot } from '#lib/slots.js';
import { reachesAll } from '#lib/team-reach.js';
import { bandFirst, guestNames } from '../band-names.js';
import { bandHistoryOn, listPositions } from '../band-rota.js';
import { seatTeams } from '../team-part.js';
import { todayIso } from '../db.js';
import { actReach, type ActRow } from '../service-acts.js';

const MAX = 200;
const TEAM_WORDS: Record<string, string> = { av: 'AV Team', creative: 'Creative', band: 'Band' };
const DESKS = ['av', 'creative'] as const;

/** Leads a team on the date, or changes the services. */
export const seesHistory = (roles: readonly AnyRole[]): boolean =>
	DESKS.some((t) => can(roles, 'rota.edit', t)) ||
	can(roles, 'band.manage') ||
	seatTeams(roles).length > 0 ||
	reachesAll(roles as AnyRole[], 'services.edit');

const first = (name: string) => name.trim().split(/\s+/)[0] ?? '';
const named = (v: string | null) => (v && v !== NOT_NEEDED ? v : '');

/** "Sound, Contemporary"; a whole-day job alone. */
function seatWords(slot: string, special: boolean): string {
	const info = SLOT_INFO[slot as keyof typeof SLOT_INFO];
	if (special || info.service === 'Both services' || parseSlot(slot)?.part === 'day')
		return info.job;
	return `${info.job}, ${serviceName(info.service)}`;
}

/** One place's change in words, or null when nothing a person would see changed. */
export function placeLine(
	what: string,
	was: string | null,
	is: string | null,
	who: string
): { words: string; by: string } | null {
	const a = named(was);
	const b = named(is);
	if (a === b) {
		if (a || (was ?? '') === (is ?? '')) return null;
		return { words: is === NOT_NEEDED ? `${what}: not needed` : `${what}: needed`, by: first(who) };
	}
	// Their own doing is said without saying so.
	if (a && !b) return { words: `${a} came off ${what}`, by: who === a ? '' : first(who) };
	if (!a) return { words: `${b} is on ${what}`, by: who === b ? '' : first(who) };
	return {
		words: `${what}: ${a} to ${b}`,
		by: who === a || who === b ? '' : first(who)
	};
}

interface Raw {
	id: number;
	at: string;
	who: string;
	key: string;
	field: string;
	was: string | null;
	now: string | null;
}

export async function dayHistory(
	db: D1Database,
	roles: readonly AnyRole[],
	date: string
): Promise<DayHistory> {
	const { results: rows } = await db
		.prepare(`SELECT service_id AS id, special, note FROM av_sundays WHERE date = ?1`)
		.bind(date)
		.all<{ id: string; special: number | string; note: string }>();
	const special = new Map(rows.map((r) => [r.id, String(r.special) === '1']));
	const title = new Map(rows.map((r) => [r.id, r.note]));
	const ids = JSON.stringify(rows.map((r) => r.id));
	const desks = DESKS.filter((t) => can(roles, 'rota.edit', t));
	const band = can(roles, 'band.manage');
	const teams: string[] = [
		...desks,
		...seatTeams(roles),
		...(band ? ['band'] : []),
		...(can(roles, 'choir.manage') ? ['choir'] : [])
	];
	const shared = reachesAll(roles as AnyRole[], 'services.edit');
	const none = { results: [] as never[] };
	const [acts, av, other, bandRows, types, edits] = await Promise.all([
		shared
			? db
					.prepare(
						`SELECT id, at, who, kind, words, was, undone_at FROM service_acts WHERE on_date = ?1
						 ORDER BY id DESC LIMIT ?2`
					)
					.bind(date, MAX)
					.all<Pick<ActRow, 'id' | 'at' | 'who' | 'kind' | 'words' | 'was' | 'undone_at'>>()
			: none,
		db
			.prepare(
				`SELECT id, at, who, row_key AS key, field, old_value AS was, new_value AS now
				 FROM av_history WHERE area = 'sundays' AND field != 'away'
				   AND row_key IN (SELECT value FROM json_each(?1)) ORDER BY id DESC LIMIT ?2`
			)
			.bind(ids, MAX)
			.all<Raw>(),
		teams.length
			? db
					.prepare(
						`SELECT id, at, who, service_id AS key, team, field, old_value AS was, new_value AS now
						 FROM service_history WHERE service_id IN (SELECT value FROM json_each(?1))
						   AND team IN (SELECT value FROM json_each(?2)) ORDER BY id DESC LIMIT ?3`
					)
					.bind(ids, JSON.stringify(teams), MAX)
					.all<Raw & { team: string }>()
			: none,
		band ? bandHistoryOn(db, date, MAX) : [],
		db
			.prepare(
				`SELECT id, at, who, row_key AS key, field, old_value AS was, new_value AS now
				 FROM catalogue_history WHERE area = 'types'
				   AND (field IN ('time', 'place') OR field LIKE 'job:%')
				   AND (new_value LIKE '%, on ' || ?1 OR new_value LIKE '%, from ____-__-__')
				 ORDER BY id DESC LIMIT ?2`
			)
			.bind(date, MAX)
			.all<Raw>(),
		db
			.prepare(
				`SELECT id, at, who, type, words, undone_at, undone_by, on_date, scope FROM service_edits
				 WHERE (type != '' AND (on_date = ?1 OR (scope = 'later' AND on_date <= ?1)))
				    OR service_id IN (SELECT value FROM json_each(?2))
				 ORDER BY id DESC LIMIT ?3`
			)
			.bind(date, ids, MAX)
			.all<{
				id: number;
				at: string;
				who: string;
				type: string;
				words: string;
				undone_at: string | null;
				undone_by: string | null;
				on_date: string;
				scope: string;
			}>()
	]);
	const people: HistoryLine[] = [];
	const times: HistoryLine[] = [];
	const sunday = rows.some((r) => String(r.special) !== '1');
	const where = (id: string) => (rows.length > 1 && special.get(id) ? `${title.get(id)}: ` : '');
	const jobs = (key: string) => catalog().jobs.find((j) => j.key === key);
	const mayJob = (key: string) =>
		shared || (desks as readonly string[]).includes(jobs(key)?.team ?? '');

	// A change saved from the panel says everything in one line; its own rows carry the same moment.
	const grouped = new Set<string>();
	for (const e of edits.results) {
		grouped.add(`${e.at}|${e.who}`);
		if (e.undone_at) grouped.add(`${e.undone_at}|${e.undone_by}`);
		if (!shared || (e.type && !sunday)) continue;
		const what = e.type ? `${serviceName(serviceIdOf(e.type))}: ` : '';
		const span = e.scope === 'later' ? `, from ${short(e.on_date)} on` : '';
		const words = (JSON.parse(e.words) as string[]).join('; ');
		times.push({
			id: `e${e.id}`,
			at: e.at,
			by: first(e.who),
			words: `${what}${words}${span}${e.undone_at ? ' (undone)' : ''}`,
			...(!e.undone_at && e.on_date >= todayIso() ? { undo: e.id } : {})
		});
	}

	for (const r of acts.results) {
		const { name, words } = JSON.parse(r.words) as { name: string; words: string };
		const line: HistoryLine = {
			id: `x${r.id}`,
			at: r.at,
			by: first(r.who),
			words: `${name}: ${words}${r.undone_at ? ' (undone)' : ''}`,
			...(!r.undone_at && date >= todayIso() ? { undo: r.id, act: true } : {})
		};
		times.push(line);
		if (actReach(r).teams.length) people.push(line);
	}

	for (const r of av.results) {
		const at = { id: `a${r.id}`, at: r.at };
		if (isSlotKey(r.field)) {
			if (!(desks as readonly string[]).includes(slotTeam(r.field))) continue;
			const l = placeLine(seatWords(r.field, !!special.get(r.key)), r.was, r.now, r.who);
			if (l) people.push({ ...at, by: l.by, words: where(r.key) + l.words });
		} else if (r.field === 'standby' || r.field === 'learning') {
			if (!(desks as readonly string[]).includes('av')) continue;
			const l = placeLine(r.field === 'standby' ? 'Standby' : 'Learning', r.was, r.now, r.who);
			if (l) people.push({ ...at, by: l.by, words: where(r.key) + l.words });
		} else if (shared && !grouped.has(`${r.at}|${r.who}`)) {
			const words = { added: 'Added to the Schedule', archived: '' }[r.field];
			if (words) times.push({ ...at, by: first(r.who), words: where(r.key) + words });
			else if (r.field === 'archived')
				times.push({
					...at,
					by: first(r.who),
					words:
						where(r.key) + (r.now === 'yes' ? 'Taken off the Schedule' : 'Back on the Schedule')
				});
		}
	}

	const answers = (other.results as (Raw & { team: string })[]).filter((r) =>
		r.field.startsWith('answer:')
	);
	const [answered, positions] = await Promise.all([
		guestNames(
			db,
			answers.flatMap((r) => [r.who, r.was ?? ''])
		),
		answers.some((r) => r.team === 'band')
			? listPositions(db).then((l) => new Map(l.map((p) => [p.id, p.name])))
			: new Map<string, string>()
	]);

	/** Band changes the time's own line already says. */
	const said = new Set(
		other.results.filter((r) => r.team === 'band' && r.field === 'callTime').map((r) => r.at)
	);
	for (const r of other.results as (Raw & { team: string })[]) {
		const at = { id: `s${r.id}`, at: r.at };
		if (r.field.startsWith('answer:')) {
			const place = r.field.slice(7);
			const what = isSlotKey(place)
				? seatWords(place, !!special.get(r.key))
				: place === 'choir'
					? 'the choir'
					: (positions.get(place) ?? 'a band place');
			const who = bandFirst(answered, r.was ?? '');
			const by = bandFirst(answered, r.who);
			people.push({
				...at,
				by: '',
				words:
					where(r.key) +
					(r.now === 'undo'
						? `${who}'s recorded answer for ${what} was taken back by ${by}`
						: `${who} ${r.now === 'yes' ? 'said yes to' : "can't make"} ${what} (recorded by ${by})`)
			});
		} else if (r.field === 'callTime') {
			const team = TEAM_WORDS[r.team] ?? r.team;
			times.push({
				...at,
				by: first(r.who),
				words: r.now
					? `${where(r.key)}${team}: be there by ${callTimeWords(r.now)}`
					: `${where(r.key)}${team}: no "be there by" time`
			});
		} else if (isSlotKey(r.field)) {
			const l = placeLine(seatWords(r.field, !!special.get(r.key)), r.was, r.now, r.who);
			if (l) people.push({ ...at, by: l.by, words: where(r.key) + l.words });
		}
	}

	for (const r of bandRows) {
		const at = { id: `b${r.id}`, at: r.at };
		const of = r.service ? `, ${serviceName(r.service)}` : '';
		// No author: the band's own people give and take places here, and it keeps no names.
		if (r.kind === 'seat' || r.kind === 'seat-undo') {
			if (r.was !== r.now || r.now === 'filled')
				people.push({
					...at,
					by: '',
					words: `Band, ${r.position ?? 'a place'}${of}: ${r.now === 'filled' ? 'someone is on it' : 'open'}`
				});
		} else if (r.kind === 'service' && !said.has(r.at))
			times.push({
				...at,
				by: first(r.who),
				words: `Band${of}: ${r.now === 'details' ? 'times or notes changed' : r.now}`
			});
	}

	for (const r of sunday ? types.results : []) {
		const m = /^(.*), (on|from) (\d{4}-\d{2}-\d{2})$/.exec(r.now ?? '');
		if (!m || (m[2] === 'on' ? m[3] !== date : m[3] > date)) continue;
		if (grouped.has(`${r.at}|${r.who}`)) continue;
		const job = r.field.startsWith('job:') ? r.field.slice(4) : '';
		if (job ? !mayJob(job) : !shared) continue;
		const what = job
			? `${jobs(job)?.name ?? 'A job'} ${m[1]}`
			: r.field === 'time'
				? `starts at ${clockWords(m[1]) || m[1]}`
				: `in ${catalog().places.find((p) => p.id === m[1])?.name ?? 'no set place'}`;
		times.push({
			id: `c${r.id}`,
			at: r.at,
			by: first(r.who),
			words: `${serviceName(serviceIdOf(r.key))}: ${what}${m[2] === 'from' ? `, from ${short(m[3])} on` : ''}`
		});
	}
	const newest = (a: HistoryLine, b: HistoryLine) => b.at.localeCompare(a.at);
	return {
		people: teams.length ? people.sort(newest).slice(0, MAX) : null,
		times: times.sort(newest).slice(0, MAX)
	};
}

const short = (iso: string) =>
	new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-US', {
		day: 'numeric',
		month: 'long',
		timeZone: 'UTC'
	});
