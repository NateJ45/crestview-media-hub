// The page's actions for a leader (slice 6, docs/SERVICE-PAGE-PLAN.md section 5): Fill, ask, suggest,
// undo, the nudge and the message. The route spreads this object and `own-actions.ts`. Every write
// uses a path that exists and checks the team on the server (`requireDesk`, `requireBand`): hiding a
// button is never the check.
//
// AV and Creative: `callAction`, through `bothDesksActions()` (`slot`, `ask`, `askInTurn`,
// `stopInTurn`, `withdraw`, `fillNow`), always with `expected`, and `acceptPicks` for a suggestion.
// The band: `setBandSlot` with `expected` and `version` (the hub's own tables, never `callAction`).
// Nothing here emails anyone but a recorded "can't", which tells the leaders as the person's own
// press does; a nudge is a row and a phone notice.
import { env } from 'cloudflare:workers';
import { fail, isActionFailure, redirect, type Actions } from '@sveltejs/kit';
import { bandNumbersOf, bandTypeOf, parseServiceKey, usualBandNeed } from '#lib/band.js';
import { catalog } from '#lib/catalog.js';
import { jobTeam as slotTeamOfJob } from '#lib/rota-teams.js';
import { NOT_NEEDED } from '#lib/rota-types.js';
import { sundayFrom } from '#lib/pco-extras.js';
import { everySeat, isSlotKey, parseSlot, personIn, slotTeam as seatTeamOf } from '#lib/slots.js';
import { isDesk } from '#lib/team-pick.js';
import {
	NEED_MAX,
	ROOM_OF,
	askedTodayWords,
	nudgedWords,
	putOnWords,
	stepWords,
	undoStopWords,
	type PutOn
} from '#lib/service-lead.js';
import { PAGE_TEAM_IDS, type CardTeam, type PageTeam } from '#lib/service-page.js';
import { fillOpenSlot, runEdit, type EditDeps } from '../admin-actions.js';
import { NO_SHEET_BY, OTHER_DESK, deskDeps as ownDeps, requireDesk } from '../admin-route.js';
import { takeOnNewcomer } from '../band-desk-actions.js';
import { bandBy, requireBand } from '../band-route.js';
import { listBandServices, setBandSlot } from '../band-rota.js';
import { requireCan } from '../guards.js';
import { saveDraft, viewerOf } from '../chat.js';
import { getService, todayIso, withTeamSeats } from '../db.js';
import { send } from '../roster-setup.js';
import { seatTeams } from '../team-part.js';
import { personKey } from '../person-key.js';
import { queuePush, queuePushAfterUndo } from '../push-run.js';
import { acceptPicks } from '../rota-draft.js';
import { jobsToAdd } from './lead.js';
import { can } from '#lib/capabilities.js';
import { recordBand, recordRota, type RecordOutcome } from '../recorded-answers.js';
import { bothDesksActions, deskDeps } from '../schedule-desk.js';
import { clockWords, recordNudge, takeBackNudge } from '../service-nudges.js';
import { teamSeatActions } from '../team-seats.js';
import { toldAfter, type SeatChange } from '../told.js';

interface Event {
	request: Request;
	locals: App.Locals;
	url: URL;
}

const text = (f: FormData, k: string) => String(f.get(k) ?? '').trim();
const STALE = 'Someone changed that just now. The page shows what is there now.';
const GONE = 'That service is not there any more.';
const MESSAGE_MAX = 500;
/** The date of the page the write was sent to. */
const PAST = 'That day is over.';
const DATE_IN_PATH = /\/my\/schedule\/(\d{4}-\d{2}-\d{2})/;

/** Whether the people a write put on or took off hear of it, and how: the end of the page's message. */
const heard = (
	{ locals, url }: { locals: App.Locals; url: URL },
	team: string,
	changes: readonly SeatChange[]
): Promise<string> =>
	toldAfter(env.DB, env, {
		team,
		date: DATE_IN_PATH.exec(url.pathname)?.[1] ?? '',
		changes,
		me: [locals.rota ?? '', personKey(locals)]
	});

/** One place changing hands: who was on it, and who is now. */
const swapped = (was: string, now: string): SeatChange[] => [
	...(now && now !== NOT_NEEDED ? [{ person: now, on: true }] : []),
	...(was && was !== NOT_NEEDED ? [{ person: was, on: false }] : [])
];

/** A write's own answer, with who hears of it beside it. A refusal is passed on as it is. */
async function withTold(write: Promise<unknown>, told: Promise<string>): Promise<unknown> {
	const [r, words] = await Promise.all([write, told]);
	return isActionFailure(r) ? r : { ...(r as object), told: words };
}

/** The page's team words ('av', 'creative', 'band') or null. */
const teamOf = (v: string): PageTeam | null =>
	(PAGE_TEAM_IDS as readonly string[]).includes(v) ? (v as PageTeam) : null;

/** One of the three, or a team added in the hub that this person leads. */
const cardTeamOf = (locals: App.Locals, v: string): CardTeam | null =>
	teamOf(v) ?? (seatTeams(locals.roles).includes(v) ? v : null);

/** The one door for a team: its desk's capability (the band: `band.manage` and the switch). */
async function guard(locals: App.Locals, url: URL, team: CardTeam) {
	if (team === 'band') {
		const w = await requireBand(locals, url, 'band.manage');
		return { by: bandBy(w), rota: w.rota ?? '' };
	}
	if (!isDesk(team)) {
		// A team added in the hub: its own leader, by the same capability its "Who's on" page asks.
		requireCan(locals, 'rota.edit', url, team);
		const who = locals.rota || personKey(locals);
		return { by: who, rota: who };
	}
	const w = requireDesk(locals, team, url, 'rota.edit');
	return { by: w.rota, rota: w.rota };
}

/** What a write to a team's places needs; null when that team's rota cannot be saved as this person. */
const depsOf = async (
	team: CardTeam,
	rota: string,
	deps: (rota: string) => EditDeps
): Promise<EditDeps | null> => (isDesk(team) ? ownDeps(team, rota, deps) : deps(rota));

function parseJson(raw: string): unknown[] {
	try {
		const v = JSON.parse(raw);
		return Array.isArray(v) ? v.slice(0, 60) : [];
	} catch {
		return [];
	}
}

/** The leader's list of places to fill, cut to the shape a write needs. Bad rows are dropped. */
function parsePuts(team: CardTeam, raw: string): PutOn[] {
	const out: PutOn[] = [];
	for (const v of parseJson(raw)) {
		const o = (v ?? {}) as Record<string, unknown>;
		const rowId = String(o.rowId ?? '');
		const person = String(o.person ?? '').trim();
		if (!rowId || !person) continue;
		if (team === 'band') {
			const b = (o.band ?? {}) as Record<string, unknown>;
			const serviceKey = String(b.serviceKey ?? '');
			const positionId = String(b.positionId ?? '');
			const seat = Number(b.seat);
			if (!parseServiceKey(serviceKey) || !positionId || !(seat >= 1)) continue;
			out.push({ team, rowId, slot: '', person, band: { serviceKey, positionId, seat } });
		} else {
			const slot = String(o.slot ?? '');
			if (!isSlotKey(slot)) continue;
			out.push({ team, rowId, slot, person });
		}
	}
	return out;
}

/** Every place must be this team's own; one that is not refuses the whole press. */
const allMine = (team: CardTeam, list: readonly PutOn[]) =>
	list.every((p) => (team === 'band' ? !!p.band : seatTeamOf(p.slot) === team));

/** True when a place is on a day that is over, whatever page the write was sent to. */
async function anyPast(list: readonly PutOn[], today: string): Promise<boolean> {
	// A band place names its own service, so that is what is read, not the row beside it.
	const ids = list.map((p) => (p.band ? parseServiceKey(p.band.serviceKey)!.serviceId : p.rowId));
	const rows = await Promise.all([...new Set(ids)].map((id) => getService(env.DB, id)));
	return rows.some((r) => !!r && r.date.slice(0, 10) < today);
}

/** Puts one person in one open place: the team's own write, with nobody there as `expected`. */
async function putOne(d: EditDeps | null, by: string, p: PutOn): Promise<string | null> {
	if (p.band) {
		const r = await setBandSlot(env.DB, { ...p.band, person: p.person, expected: '', by });
		if (r.ok) return null;
		return r.reason === 'not-member' ? 'Someone is not on the band yet.' : STALE;
	}
	const r = await fillOpenSlot(d!, by, { id: p.rowId, slot: p.slot, person: p.person });
	return r.ok ? null : r.message;
}

/** Each place in turn; one filled meanwhile is skipped and said so. */
async function putEach(d: EditDeps | null, by: string, list: readonly PutOn[]) {
	const done: PutOn[] = [];
	let problem = '';
	for (const p of list) {
		const refused = await putOne(d, by, p);
		if (refused === null) done.push(p);
		else problem ||= refused;
	}
	return { done, problem };
}

async function putSaid(event: Event, team: CardTeam, done: PutOn[], problem: string) {
	if (!done.length) return fail(409, { message: problem || STALE });
	// One person at two services is one person.
	const people = [...new Set(done.map((p) => p.person))];
	return {
		message: [putOnWords(people.length) + '.', problem].filter(Boolean).join(' '),
		suggested: { team, done },
		told: await heard(
			event,
			team,
			people.map((person) => ({ person, on: true }))
		)
	};
}

const LAST_TAKEN = 'Someone is on the last place. Take them off it first.';

/** One more or one fewer of a rota job on one date: `addSeat`, or an open place marked not needed. */
async function stepRota(
	d: EditDeps,
	by: string,
	ask: {
		team: CardTeam;
		id: string;
		part: string;
		job: string;
		seen: number;
		to: number;
		date: string;
	}
): Promise<string | null> {
	const row = await getService(env.DB, ask.id);
	// The place belongs to the date of the page it was sent from, never to another day.
	if (!row || row.date.slice(0, 10) !== ask.date) return GONE;
	const [full] = await withTeamSeats(env.DB, [row]);
	const here = everySeat(full).filter((k) => {
		const s = parseSlot(k);
		const v = personIn(full, k);
		return s?.part === ask.part && s.job === ask.job && v !== undefined && v !== NOT_NEEDED;
	});
	if (here.length !== ask.seen) return STALE;
	// A job the date does not have yet: only one its services can take ("Add a job").
	if (
		!here.length &&
		!jobsToAdd(row, ask.team, { ...full.slots, ...full.teamSlots }).some(
			(j) => j.part === ask.part && j.job === ask.job
		)
	)
		return GONE;
	const form = new FormData();
	form.set('id', ask.id);
	if (ask.to > ask.seen) {
		form.set('seat', `${ask.part} ${ask.job}`);
		const r = await runEdit('seat', form, by, d);
		return r.ok ? null : r.message;
	}
	const open = here.filter((k) => personIn(full, k) === '').at(-1);
	if (!open) return LAST_TAKEN;
	form.set('slot', open);
	form.set('value', NOT_NEEDED);
	form.set('expected', '');
	const r = await runEdit('slot', form, by, d);
	return r.ok ? null : r.message;
}

/**
 * One more or one fewer of a band place on one Sunday: the date's own number, written by the
 * catalogue (Rota setup's "This date only"), which then makes or puts away the open places. The
 * band's places are numbered and a held one is never taken away, so the last must be open.
 */
async function stepBand(
	d: EditDeps,
	by: string,
	today: string,
	ask: { part: string; job: string; seen: number; to: number; date: string }
): Promise<string | null> {
	const s = (await listBandServices(env.DB, ask.date, ask.date)).find((x) => x.key === ask.part);
	const type = bandTypeOf(ask.part);
	if (!s || type === 'special') return GONE;
	const here = s.seats.filter((x) => x.positionId === ask.job);
	if (here.length !== ask.seen) return STALE;
	if (ask.to < ask.seen && here.some((x) => x.seat > ask.to && x.person)) return LAST_TAKEN;
	const usual = usualBandNeed(bandNumbersOf(catalog()), type, ask.job, sundayFrom(today));
	const r = await send(
		d,
		by,
		{
			action: 'setTypeJobs',
			by,
			type,
			team: 'worship',
			counts: { [ask.job]: ask.to },
			expected: { [ask.job]: usual },
			scope: 'date',
			date: ask.date
		},
		{ type, team: 'worship', counts: { [ask.job]: ask.to }, scope: 'date', date: ask.date },
		'That number'
	);
	if (r.ok) await Promise.resolve(d.refresh?.()).catch(() => {});
	return r.ok ? null : r.message;
}

export function leadActionsWith(
	deps: (rota: string) => EditDeps = deskDeps,
	/** Today in the church's time zone (a spec gives its own). */
	today: () => string = todayIso
): Actions {
	const desks = bothDesksActions(deps) as Record<string, (e: never) => Promise<unknown>>;
	const pick = (...names: string[]) =>
		Object.fromEntries(names.filter((n) => desks[n]).map((n) => [n, desks[n]]));

	return {
		// Fill, Change, Clear, Ask and the in-turn asks: the Schedule desk's own writes, routed by
		// the cell's team (`bothDesksActions`), each with `expected`. Nothing new writes the rota.
		...pick('ask', 'askInTurn', 'stopInTurn', 'withdraw'),

		// A place of a team added in the hub goes to the action its "Who's on" page posts, which asks
		// that team's own door. The place decides whose it is, never a field that names a team.
		slot: async (event: Event) => {
			const f = await event.request.clone().formData();
			const slot = text(f, 'slot');
			if (!isSlotKey(slot)) return desks.slot(event as never);
			const team = seatTeamOf(slot);
			return withTold(
				isDesk(team)
					? desks.slot(event as never)
					: teamSeatActions(() => deps(event.locals.rota ?? '')).slot(event),
				heard(event, team, swapped(text(f, 'expected'), text(f, 'value')))
			);
		},
		fillNow: async (event: Event) => {
			const f = await event.request.clone().formData();
			const slot = text(f, 'slot');
			const write = desks.fillNow(event as never);
			if (!isSlotKey(slot)) return write;
			return withTold(write, heard(event, seatTeamOf(slot), swapped('', text(f, 'person'))));
		},

		// How many of a job this date needs, one at a time. `seen` is the number the page showed, so a
		// change made meanwhile is refused, and Undo is the same write with the two swapped.
		needed: async ({ request, locals, url }: Event) => {
			const f = await request.formData();
			const team = cardTeamOf(locals, text(f, 'team'));
			if (!team) return fail(403, { message: OTHER_DESK });
			const { by, rota } = await guard(locals, url, team);
			const part = text(f, 'part');
			const job = text(f, 'job');
			const seen = Number(text(f, 'seen') || NaN);
			const to = Number(text(f, 'to') || NaN);
			const step = Math.abs(to - seen);
			if (!part || !job || !(seen >= 0 && to >= 0 && to <= NEED_MAX) || step !== 1)
				return fail(400, { message: 'One more or one fewer at a time.' });
			const date = DATE_IN_PATH.exec(url.pathname)?.[1] ?? '';
			if (date < today()) return fail(409, { message: PAST });
			const d = team === 'band' ? deps(rota) : await depsOf(team, rota, deps);
			if (!d) return fail(409, { message: NO_SHEET_BY });
			if (team === 'band') requireCan(locals, 'jobs.manage', url, 'worship');
			else if (slotTeamOfJob(job) !== team) return fail(403, { message: OTHER_DESK });
			const refused =
				team === 'band'
					? await stepBand(d, by, today(), { part, job, seen, to, date })
					: await stepRota(d, by, { team, id: text(f, 'id'), part, job, seen, to, date });
			if (refused) return fail(409, { message: refused });
			return { message: stepWords(to - seen) };
		},

		// "Put on 3 people": the people a leader ticked for the open places of one job. Their choice
		// stands whatever the reasons beside a name said (as "Put on anyway" always has).
		putOn: async (event: Event) => {
			const { request, locals, url } = event;
			const f = await request.formData();
			const team = cardTeamOf(locals, text(f, 'team'));
			if (!team) return fail(403, { message: OTHER_DESK });
			const { by, rota } = await guard(locals, url, team);
			const list = parsePuts(team, text(f, 'picks'));
			if (!list.length) return fail(400, { message: 'Nobody was picked.' });
			if (!allMine(team, list)) return fail(403, { message: OTHER_DESK });
			if (await anyPast(list, today())) return fail(409, { message: PAST });
			const d = team === 'band' ? null : await depsOf(team, rota, deps);
			if (team !== 'band' && !d) return fail(409, { message: NO_SHEET_BY });
			const { done, problem } = await putEach(d, by, list);
			return putSaid(event, team, done, problem);
		},

		// A band seat: pick a person or leave it open, guarded on the person and version the page
		// saw. Undo is the same write the other way round (`undo` set).
		bandSlot: async ({ request, locals, url }: Event) => {
			const w = await requireBand(locals, url, 'band.manage');
			const f = await request.formData();
			const serviceKey = text(f, 'serviceKey');
			const positionId = text(f, 'positionId');
			const seat = Number.parseInt(text(f, 'seat'), 10);
			if (!parseServiceKey(serviceKey) || !positionId || !(seat >= 1))
				return fail(400, { message: 'That seat is not there.' });
			// Someone on the worship team who is not on the band yet is put on it by the pick.
			const taken = await takeOnNewcomer(w, text(f, 'person'));
			if (!taken.ok) return fail(taken.status as 400, { message: taken.message });
			const version = f.has('version') ? Number.parseInt(text(f, 'version'), 10) : undefined;
			const r = await setBandSlot(env.DB, {
				serviceKey,
				positionId,
				seat,
				person: taken.person,
				expected: text(f, 'expected'),
				version: Number.isFinite(version) ? version : undefined,
				by: bandBy(w),
				undo: f.has('undo')
			});
			if (!r.ok) {
				if (r.reason === 'not-member')
					return fail(400, { message: 'That person is not on the band yet. Add them on People.' });
				if (r.reason === 'no-seat')
					return fail(404, { message: 'That seat is not there any more.' });
				return fail(409, { message: STALE });
			}
			if (f.has('undo')) return { message: 'Put back as it was.' };
			const told = await heard({ locals, url }, 'band', swapped(text(f, 'expected'), taken.person));
			return { message: 'Saved.', told };
		},

		// "They told me": a yes or a can't the person gave this leader, or Undo of one. Everything is
		// in recorded-answers.ts; here only the door: a leader who may change that team's people.
		record: async ({ request, locals, url }: Event) => {
			const f = await request.formData();
			const answer = text(f, 'answer');
			if (answer !== 'yes' && answer !== 'no' && answer !== 'undo')
				return fail(400, { message: 'Pick an answer.' });
			const by = personKey(locals);
			const person = text(f, 'person');
			let r: RecordOutcome;
			if (f.has('serviceKey')) {
				await guard(locals, url, 'band');
				const seat = Number.parseInt(text(f, 'seat'), 10);
				const serviceKey = text(f, 'serviceKey');
				if (!parseServiceKey(serviceKey) || !(seat >= 1))
					return fail(400, { message: 'That seat is not there.' });
				r = await recordBand(
					env.DB,
					{ serviceKey, positionId: text(f, 'positionId'), seat, person, answer, by },
					today()
				);
			} else {
				const slot = text(f, 'slot');
				if (!isSlotKey(slot)) return fail(400, { message: 'That place is not there.' });
				const team = cardTeamOf(locals, seatTeamOf(slot));
				if (!team) return fail(403, { message: OTHER_DESK });
				const { rota } = await guard(locals, url, team);
				const d = await depsOf(team, rota, deps);
				if (!d) return fail(409, { message: NO_SHEET_BY });
				const leads = (t: string) =>
					isDesk(t) ? can(locals.roles, 'rota.edit', t) : seatTeams(locals.roles).includes(t);
				r = await recordRota(d, { rowId: text(f, 'id'), slot, person, answer, by, leads }, today());
			}
			if (!r.ok) return fail(409, { message: r.message });
			// The leaders have cover to find.
			if (answer === 'no') queuePush();
			return { message: r.message };
		},

		// "Put on 2 people": every place of one team in one press. AV goes through `acceptPicks`
		// (which re-checks each pick against the rota as it is now), Creative through the same
		// guarded `fillOpenSlot` (`expected` empty), the band through `setBandSlot`. A place filled
		// meanwhile is skipped and said so; the ones that went in are what Undo puts back.
		suggest: async (event: Event) => {
			const { request, locals, url } = event;
			const f = await request.formData();
			const team = teamOf(text(f, 'team'));
			if (!team) return fail(400, { message: 'That team is not on this page.' });
			const { by, rota } = await guard(locals, url, team);
			const list = parsePuts(team, text(f, 'picks'));
			if (!list.length) return fail(400, { message: 'Nothing was picked.' });
			if (!allMine(team, list)) return fail(403, { message: OTHER_DESK });
			const d = team === 'band' ? null : await depsOf(team, rota, deps);
			if (team !== 'band' && !d) return fail(409, { message: NO_SHEET_BY });
			if (team === 'av') {
				const r = await acceptPicks(
					d!,
					rota,
					list.map((p) => ({ serviceId: p.rowId, slot: p.slot, person: p.person })),
					today()
				);
				const done = list.filter((p) => r.filled.includes(`${p.rowId}:${p.slot}`));
				return putSaid(event, team, done, r.ok ? '' : r.message);
			}
			const { done, problem } = await putEach(d, by, list);
			return putSaid(event, team, done, problem);
		},

		// Undo of a suggestion: each place goes back to open only while the person just put on is
		// still there (`expected`). The first one that has changed stops the rest and says who is on.
		undoSuggest: async ({ request, locals, url }: Event) => {
			const f = await request.formData();
			const team = cardTeamOf(locals, text(f, 'team'));
			if (!team) return fail(400, { message: 'That team is not on this page.' });
			const { by, rota } = await guard(locals, url, team);
			const list = parsePuts(team, text(f, 'done'));
			if (!allMine(team, list)) return fail(403, { message: OTHER_DESK });
			if (await anyPast(list, today())) return fail(409, { message: PAST });
			const d = team === 'band' ? null : await depsOf(team, rota, deps);
			if (team !== 'band' && !d) return fail(409, { message: NO_SHEET_BY });
			let undone = 0;
			for (const p of list) {
				if (team === 'band') {
					const r = await setBandSlot(env.DB, {
						serviceKey: p.band!.serviceKey,
						positionId: p.band!.positionId,
						seat: p.band!.seat,
						person: '',
						expected: p.person,
						by,
						undo: true
					});
					if (!r.ok)
						return fail(409, {
							message: undoStopWords(r.reason === 'stale' ? (r.now ?? '') : ''),
							undone
						});
				} else {
					const form = new FormData();
					form.set('id', p.rowId);
					form.set('slot', p.slot);
					form.set('value', '');
					form.set('expected', p.person);
					const r = await runEdit('slot', form, rota, d!);
					if (!r.ok) return fail(409, { message: undoStopWords(r.current ?? ''), undone });
				}
				undone++;
			}
			return { message: 'Put back as it was.', undone };
		},

		// "Remind": the people of a team who have not answered, once a day each. `people` names some
		// of them (none sent: all of them). Each gets the note in For you and a phone notice, sent once
		// the Undo is over; no email. `undo` is the time of a press, and takes that press back.
		nudge: async ({ request, locals, url }: Event) => {
			const f = await request.formData();
			const team = teamOf(text(f, 'team'));
			if (!team) return fail(400, { message: 'That team is not on this page.' });
			const { by, rota } = await guard(locals, url, team);
			const rowId = text(f, 'id');
			const day = today();
			const row = await getService(env.DB, rowId);
			if (!row || row.date.slice(0, 10) < day)
				return fail(404, { message: 'That service is not there any more.' });
			const who = rota || by || personKey(locals);
			const undo = text(f, 'undo');
			if (undo) {
				const back = await takeBackNudge(env.DB, { rowId, team, by: who, at: undo });
				return { message: back ? 'Taken back.' : 'There was nothing to take back.' };
			}
			const people = text(f, 'people');
			const r = await recordNudge(env.DB, {
				rowId,
				team,
				by: who,
				today: day,
				band: team === 'band',
				...(people ? { people: parseJson(people).map(String) } : {})
			});
			if (!r.ok)
				return fail(r.reason === 'today' ? 409 : 404, {
					message:
						r.reason === 'today'
							? askedTodayWords(clockWords(r.at))
							: 'That service is not there any more.'
				});
			if (r.people.length) queuePushAfterUndo(r.people);
			return { message: nudgedWords(r.people.length), asked: r.people.length, at: r.at };
		},

		// "Message AV Team": the team's own room with the date and names in the box, not sent. The
		// words are kept as this person's own unsent draft (`saveDraft`, which asks the room's door),
		// then the page opens the room. The per-Sunday crew rooms stay shelved.
		message: async ({ request, locals, url }: Event) => {
			requireCan(locals, 'chat.post', url);
			const f = await request.formData();
			const team = teamOf(text(f, 'team'));
			if (!team) return fail(400, { message: 'That team is not on this page.' });
			const words = String(f.get('words') ?? '').slice(0, MESSAGE_MAX);
			const room = ROOM_OF[team];
			if (!(await saveDraft(env.DB, viewerOf(locals), room, words)))
				return fail(403, { message: 'You cannot post in that room.' });
			redirect(303, `/my/chat/r/${encodeURIComponent(room)}`);
		}
	};
}

export const leadActions: Actions = leadActionsWith();
