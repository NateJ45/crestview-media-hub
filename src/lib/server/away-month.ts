// Away dates on My Schedule (docs/REFERENCE.md "Away dates on My Schedule"): what the month shows a person
// about their own days, and the one save behind pressing days on it. Hub first, as every away save:
// `away_dates` through away-store, then the rota's own record through the same `setAway` the rest of the
// hub uses, with its answer kept on the row. Nobody is emailed, nobody is taken off a job and nothing
// is declined: a day they hold an AV or Creative job on stays theirs, and the answer says so.
// The person is always the viewer. A reason is for them and, when the page they wrote it on said so, the
// leaders who already see the days (away-reasons.ts); one from an older page, or from anyone under 18,
// is theirs alone. It is never audited, logged or sent anywhere.
import { heldWordsOn } from '#lib/service-words.js';
import type { Service, Setup } from '#lib/rota-types.js';
import {
	AHEAD_DAYS,
	awayItems,
	daysOf,
	isDay,
	leftOf,
	lengthOf,
	plusDays,
	REASON_MAX,
	RUN_MAX_DAYS,
	runsOf,
	type AwayMonth
} from '#lib/away-days.js';
import { covers, isWish } from '#lib/away-dates.js';
import { finishedToday } from '#lib/service-day.js';
import { jobWords, jobsOf, longDate } from '#lib/team.js';
import type { ActionResult } from '#lib/rota-types.js';
import { addAway, cutAway, endAway, liveAway, ownReasons } from './away-store.js';
import { sheetAnswer } from './away-dates.js';
import { mySundays } from './band-member.js';
import { bandOn, listBandMembers, listPositions } from './band-rota.js';
import { audit, getMeta, servicesInRange, sheetAwayOf } from './db.js';
import { getHubSettings } from './hub-settings.js';
import { isMinorNow } from './minors.js';
import { takeSelfLimit } from './self-limits.js';
import { callAction, type SheetEnv } from './sheet.js';

/** The band seats a person holds in the next year, one line a date; none while the band rota is off. */
async function bandBusy(db: D1Database, who: string, from: string, to: string) {
	if (!bandOn(await getHubSettings(db))) return [];
	const seats = (await mySundays(db, who, from, to)).filter((s) => !s.declined);
	if (!seats.length) return [];
	const names = new Map((await listPositions(db)).map((p) => [p.id, p.name]));
	const by = new Map<string, Set<string>>();
	for (const s of seats)
		by.set(
			s.date,
			(by.get(s.date) ?? new Set()).add(names.get(s.positionId) ?? String(s.positionId))
		);
	return [...by].map(([date, jobs]) => ({ date, words: [...jobs].join(', '), rowId: null }));
}

/** The month's data for one person: their own days away and what they are already on. */
export async function loadAwayMonth(
	db: D1Database,
	i: {
		person: string;
		/** On the AV or Creative rota: their jobs there count, and the rota's own record is read. */
		onRota: boolean;
		/** May read the band rota. */
		band: boolean;
		today: string;
		action: string;
		now?: Date;
	}
): Promise<AwayMonth> {
	const last = plusDays(i.today, AHEAD_DAYS);
	const now = i.now ?? new Date();
	const [live, reasons, rows, meta, seats, young] = await Promise.all([
		liveAway(db, { person: i.person, from: i.today }),
		ownReasons(db, i.person),
		i.onRota ? servicesInRange(db, i.today, last) : ([] as Service[]),
		i.onRota ? getMeta(db) : null,
		i.band ? bandBusy(db, i.person, i.today, last) : [],
		isMinorNow(db, i.person, i.today)
	]);
	const setup: Setup | null = meta?.setup ?? null;
	const ahead = rows.filter((r) => !finishedToday(now, r, setup, i.person));
	const marked = (date: string) => live.some((r) => covers(r, date));
	const only = ahead
		.filter((r) => r.away.includes(i.person) && !jobsOf(r, i.person).length && !marked(r.date))
		.map((r) => r.date);
	return {
		items: awayItems(live, reasons, i.today, only),
		busy: [
			...ahead.flatMap((r) => {
				const jobs = jobsOf(r, i.person);
				return jobs.length ? [{ date: r.date, words: heldWordsOn(jobs, r), rowId: r.id }] : [];
			}),
			...seats
		],
		last,
		action: i.action,
		leadersSee: !young
	};
}

/**
 * Whether a person off the AV and Creative rotas keeps away days here: only someone on the band list,
 * as on the band's Me page before. `who` is `bandWho(locals)`.
 */
export async function bandKeepsAway(db: D1Database, who: string): Promise<boolean> {
	if (!who || !bandOn(await getHubSettings(db))) return false;
	return (await listBandMembers(db)).some((m) => m.rota === who);
}

export interface AwayDaysInput {
	add: string[];
	back: string[];
	reason: string;
	/**
	 * The page said beside the box that the leaders see it (`seen=leaders`). A page still open from
	 * before that sends nothing, and its reason stays the person's own.
	 */
	leadersSee?: boolean;
}

export type AwayDaysResult = { ok: true; message: string } | { ok: false; message: string };

export interface AwayDaysDeps {
	db: D1Database;
	/** The rota's own record; null for someone only on the band list (they are not on that rota). */
	sheet: SheetEnv | null;
	refresh?: () => Promise<unknown>;
}

/** The posted fields: lists of days with commas between them, and the reason as one short line. */
export function awayDaysInput(f: FormData): AwayDaysInput {
	const list = (k: string) =>
		[
			...new Set(
				String(f.get(k) ?? '')
					.split(',')
					.map((d) => d.trim())
			)
		].filter(Boolean);
	return {
		add: list('add'),
		back: list('back'),
		reason: String(f.get('reason') ?? '')
			.replace(/\s+/g, ' ')
			.trim()
			.slice(0, REASON_MAX),
		leadersSee: f.get('seen') === 'leaders'
	};
}

const count = (n: number) => `${n} ${n === 1 ? 'day' : 'days'}`;

/**
 * Save the days picked on the month. Days side by side are kept as one stretch, the rest as single
 * days; a day taken out of a stretch leaves the rest of it as it was. A day they hold an AV or
 * Creative job on is never marked on its own, and inside a stretch the job stays theirs.
 */
export async function saveAwayDays(
	d: AwayDaysDeps,
	person: string,
	input: AwayDaysInput,
	ctx: { today: string; now?: Date }
): Promise<AwayDaysResult> {
	const now = ctx.now ?? new Date();
	const { today } = ctx;
	const last = plusDays(today, AHEAD_DAYS);
	const { add, back } = input;
	if (!add.length && !back.length) return { ok: false, message: 'Press a day first.' };
	if ([...add, ...back].some((x) => !isDay(x)) || add.some((x) => back.includes(x)))
		return { ok: false, message: 'Those days did not read right. Pick them again.' };
	if ([...add, ...back].some((x) => x < today))
		return { ok: false, message: 'One of those days has already gone.' };
	if ([...add, ...back].some((x) => x > last))
		return { ok: false, message: 'That is more than a year ahead.' };

	const [live, rows] = await Promise.all([
		liveAway(d.db, { person, from: today }),
		d.sheet ? servicesInRange(d.db, today, last) : ([] as Service[])
	]);
	const dated = live.filter((r) => !isWish(r));
	const held = new Map<string, Service>();
	for (const r of rows) if (jobsOf(r, person).length) held.set(r.date, r);

	// What is new: not already away. A day with a job on its own is left out, and said.
	const runs = runsOf(add.filter((x) => !dated.some((r) => covers(r, x))));
	if (runs.some((r) => lengthOf(r) > RUN_MAX_DAYS))
		return { ok: false, message: `That is longer than ${RUN_MAX_DAYS} days. Save it in two goes.` };
	const mark = runs.filter((r) => r.from !== r.to || !held.has(r.from));
	const kept = runs.flatMap(daysOf).filter((x) => held.has(x));
	const keptWords = kept.length
		? ` You still have a job on ${kept.map(longDate).join(' and ')}: use "I can't make it" for ${kept.length === 1 ? 'it' : 'each'}.`
		: '';
	if (!mark.length && !back.length)
		return kept.length
			? { ok: false, message: `Nothing was marked.${keptWords}` }
			: { ok: true, message: 'Already marked away.' };
	// The old cap on stretches stays: twenty saves with one a day.
	if (mark.some((r) => r.from !== r.to) && !(await takeSelfLimit(d.db, 'away', person, today)))
		return { ok: false, message: 'That is a lot of changes for one day. Try again tomorrow.' };

	// 1. The hub's own record.
	const gone = new Set(back);
	const singles = dated.filter((r) => r.kind === 'date' && gone.has(r.from ?? ''));
	await endAway(
		d.db,
		singles.map((r) => r.id),
		person,
		person,
		now
	);
	for (const r of dated.filter((x) => x.kind !== 'date' && back.some((b) => covers(x, b))))
		await cutAway(d.db, r, leftOf(r, gone), person, now);
	// Asked again at the save: a page open since before someone was marked under 18 changes nothing.
	const leadersSee =
		!!input.reason &&
		input.leadersSee === true &&
		mark.length > 0 &&
		!(await isMinorNow(d.db, person, today));
	const added: { id: number; days: Set<string> }[] = [];
	for (const r of mark) {
		const { id } = await addAway(
			d.db,
			{
				person,
				kind: r.from === r.to ? 'date' : 'range',
				from: r.from,
				to: r.to,
				by: person,
				source: 'self',
				sheet: d.sheet ? 'pending' : 'none',
				reason: input.reason || null,
				leadersSee
			},
			now
		);
		added.push({ id, days: new Set(daysOf(r)) });
	}

	// 2. The rota's own record, one `setAway` a service row, as every away save does.
	let refused = 0;
	if (d.sheet) {
		const onRota = await sheetAwayOf(
			d.db,
			rows.map((r) => r.id)
		);
		const says = (id: string) => (onRota.get(id) ?? []).includes(person);
		const send = async (list: Service[], away: boolean): Promise<ActionResult> => {
			let first: ActionResult = { ok: true, version: '' };
			for (const row of list) {
				const r = await callAction(d.sheet!, {
					action: 'setAway',
					by: person,
					id: row.id,
					person,
					away
				});
				if (!r.ok && first.ok) first = r;
			}
			return first;
		};
		const free = (r: Service) => !jobsOf(r, person).length;
		for (const a of added) {
			const r = await send(
				rows.filter((s) => a.days.has(s.date) && free(s) && !says(s.id)),
				true
			);
			await sheetAnswer(d.db, [a.id], r, now);
			if (!r.ok) refused++;
		}
		const r = await send(
			rows.filter((s) => gone.has(s.date) && says(s.id)),
			false
		);
		if (!r.ok) refused++;
	}
	const marked = mark.reduce((n, r) => n + lengthOf(r), 0);
	// Counts only: never a day, never the reason.
	await audit(d.db, person, 'away:days', { away: marked, back: back.length, refused });
	try {
		await d.refresh?.();
	} catch (e) {
		console.error('refresh after an away save failed', (e as Error).message);
	}

	const one = (s: string) => longDate(s);
	const words = [
		marked
			? marked === 1
				? `Marked away on ${one(mark[0].from)}.`
				: `${count(marked)} marked away.`
			: '',
		back.length
			? back.length === 1
				? `${one(back[0])} is free again.`
				: `${count(back.length)} free again.`
			: ''
	]
		.filter(Boolean)
		.join(' ');
	return {
		ok: true,
		message: `${words}${keptWords}${refused ? ' The rota has not taken all of it yet; the leaders can see that.' : ''}`
	};
}
