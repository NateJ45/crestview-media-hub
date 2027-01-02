// Telling someone about their own date in a team added in the hub (docs/TEAMS-AS-DATA-AUDIT.md
// "Cannot yet"): what For you says (and a phone, push-rules.ts), and two emails, "You are on ..."
// and the reminder two days before. Only the person themself, only teams in use, never anyone
// else's name. The emails need MAIL_ROTA on AND a leader's switch on the Emails page, which is off
// until someone turns it on (`offUntilSet`); every send goes through member-mail.ts, from the pull.
import { shortDay } from '#lib/search/dates.js';
import { churchTime } from '#lib/push-rules.js';
import { finishedToday } from '#lib/service-day.js';
import { bySlot, personIn, slotTeam, teamSeats } from '#lib/slots.js';
import { addedJobTeams } from '#lib/team-reach.js';
import { jobWords, longDate } from '#lib/team.js';
import { NOT_NEEDED, type Service, type SlotKey } from '#lib/rota-types.js';
import { calendarFile, cardCalendar } from './calendar-feed.js';
import { addDays, getMeta, servicesInRange, withTeamSeats } from './db.js';
import { sundayPath } from './hub-paths.js';
import type { MailDeps } from './mail.js';
import { mailJobs } from './mail-words.js';
import { serviceOn, heldWordsOn } from '#lib/service-words.js';
import { kindOn, sendToMember, startRun, type MemberMailEnv, type Run } from './member-mail.js';
import { teamPlaceBlocks } from './member-blocks.js';
import { LOOK_BACK_HOURS, memberEmail, SETTLE_MINUTES } from './sunday-mail.js';
import { heldFor, myTeamCards, rowOf, teamCards } from './team-part.js';
import type { SundayCard } from './team-sundays.js';

/** From this many days before, the question is asked (the same week as an AV job's). */
export const ASK_DAYS = 7;
/** The reminder email goes this many days before, as a special service's does. */
export const REMIND_DAYS = 2;
const FROM_HOUR = 9;
const TO_HOUR = 20;
/** These emails go by day only; one held overnight goes with the first run of the morning. */
export const emailHours = (now: Date): boolean => {
	const { hour } = churchTime(now);
	return hour >= FROM_HOUR && hour < TO_HOUR;
};
/** New emails in one run; the rest go with the next, five minutes on. */
const PER_RUN = 20;

interface Put {
	at: string;
	by: string;
}
const placeKey = (serviceId: string, slot: string) => `${serviceId}|${slot}`;

/** When each filled place ahead last changed, and who changed it. */
async function putOn(db: D1Database, from: string, person?: string): Promise<Map<string, Put>> {
	const { results } = await db
		.prepare(
			`SELECT a.service_id, a.slot, a.changed_at, a.changed_by FROM assignments a
			 JOIN services s ON s.id = a.service_id
			 WHERE s.date >= ?1 AND a.person <> '' AND (?2 = '' OR a.person = ?2)`
		)
		.bind(from, person ?? '')
		.all<{ service_id: string; slot: string; changed_at: string; changed_by: string }>();
	return new Map(
		results.map((r) => [placeKey(r.service_id, r.slot), { at: r.changed_at, by: r.changed_by }])
	);
}

/** The newest time someone else put them on one of these places; '' when they did it themself. */
function toldAt(puts: Map<string, Put>, id: string, slots: readonly string[], rota: string) {
	const me = rota.trim().toLowerCase();
	return slots
		.map((k) => puts.get(placeKey(id, k)))
		.filter((p): p is Put => !!p && p.by.trim().toLowerCase() !== me)
		.reduce((last, p) => (p.at > last ? p.at : last), '');
}

const slotsOf = (card: SundayCard) => card.jobs.map((j) => j.slot as SlotKey);

export interface PlaceNote {
	/** `ask`: it is this week and they have not said. `new`: they were put on a later date. */
	kind: 'ask' | 'new';
	/** The part's id, which `?/confirm` on home takes. */
	id: string;
	/** The places it is about: one more on the same date is a new question. */
	slots: string;
	day: string;
	jobs: string;
	at: string;
}

/**
 * What For you says about one person's own dates, soonest first. A date they have answered, handed
 * back, been taken off or finished says nothing: nothing here is stored.
 */
export async function placeNotes(
	db: D1Database,
	rota: string,
	today: string,
	now: Date,
	recent: string
): Promise<PlaceNote[]> {
	if (!rota) return [];
	const cards = (await myTeamCards(db, rota, today, now)).filter((c) => !c.confirmed);
	if (!cards.length) return [];
	const puts = await putOn(db, today, rota);
	return cards.flatMap((c): PlaceNote[] => {
		const day = c.date.slice(0, 10);
		const note = {
			id: c.id, // The stored order, whatever the words say: this is compared, never read.
			slots: slotsOf(c).sort(bySlot).join(','),
			day,
			jobs: heldWordsOn(c.jobs, c)
		};
		// No time of its own: a question stays new until it is opened or answered.
		if (day <= addDays(today, ASK_DAYS)) return [{ ...note, kind: 'ask', at: '' }];
		const at = toldAt(puts, rowOf(c.id), slotsOf(c), rota);
		return at > recent ? [{ ...note, kind: 'new', at }] : [];
	});
}

// ---------- the emails ----------

export type TeamPlaceEnv = MemberMailEnv & { MAIL_ROTA?: string };

/** Everyone holding a place of an added team on these rows, with the rows they hold one on. */
function holders(rows: readonly Service[]): Map<string, Service[]> {
	const out = new Map<string, Service[]>();
	for (const s of rows)
		for (const k of teamSeats(s)) {
			const who = personIn(s, k);
			if (!who || !addedJobTeams().includes(slotTeam(k)) || who === NOT_NEEDED) continue;
			const mine = out.get(who) ?? [];
			if (!mine.includes(s)) out.set(who, [...mine, s]);
		}
	return out;
}

async function send(
	run: Run,
	rota: string,
	card: SundayCard,
	o: { soon: boolean; ref: string }
): Promise<boolean> {
	const day = card.date.slice(0, 10);
	const jobs = heldWordsOn(card.jobs, card);
	const heading = o.soon ? `Reminder for ${longDate(day)}` : `You are on ${longDate(day)}`;
	const outcome = await sendToMember(run, {
		kind: o.soon ? 'team-place-soon' : 'team-place',
		ref: o.ref,
		person: rota,
		// The same two choices the person already has for an AV job: "Your Sunday", "Schedule changes".
		setting: o.soon ? 'sunday' : 'rota',
		essential: o.soon,
		guardian: 'copy',
		// Replies go to this team's own leaders, never AV's.
		team: slotTeam(card.jobs[0].slot),
		digest: { title: heading, line: `${jobs}.`, path: sundayPath(day) },
		build: (links) => ({
			...memberEmail({
				subject: heading,
				preheader: `${jobs}.`,
				label: 'Schedule',
				heading,
				blocks: teamPlaceBlocks({
					origin: links.origin,
					date: day,
					jobs: mailJobs(card, card.jobs),
					soon: o.soon,
					answered: card.confirmed
				}),
				why: o.soon
					? 'You get this because you have a place on this date.'
					: 'You get this because a leader put you on this date.',
				links
			}),
			...calendarFile('date.ics', cardCalendar({ ...card, id: rowOf(card.id) }, run.now))
		})
	});
	return outcome === 'sent';
}

/** The reminder already said it: they were put on first, and it went after. */
async function reminded(run: Run, rota: string, id: string, at: string): Promise<boolean> {
	const kind = run.env.MAIL_TEST_TO?.trim() ? 'team-place-soon-test' : 'team-place-soon';
	const row = await run.db
		.prepare(
			`SELECT 1 FROM member_mail WHERE kind = ? AND ref = ? AND person = ? AND created_at >= ?`
		)
		.bind(kind, id, rota.trim().toLowerCase(), at)
		.first();
	return !!row;
}

/** The 5-minute pull. Returns how many went. Never throws; off, or no such team, reads nothing. */
export async function runTeamPlaceMail(
	db: D1Database,
	env: TeamPlaceEnv,
	now = new Date(),
	deps: MailDeps = {}
): Promise<number> {
	if (!kindOn(env, env.MAIL_ROTA) || !addedJobTeams().length) return 0;
	try {
		const t = churchTime(now);
		if (!emailHours(now)) return 0;
		const run = await startRun(db, env, now, deps);
		if (!run?.controls['team-place'].enabled) return 0;
		const [plain, puts, meta] = await Promise.all([
			servicesInRange(db, t.day, addDays(t.day, 366)),
			putOn(db, t.day),
			getMeta(db)
		]);
		const ahead = plain.filter((s) => !finishedToday(now, s, meta?.setup ?? null));
		const ago = (minutes: number) => new Date(now.getTime() - minutes * 60_000).toISOString();
		const [settled, oldest] = [ago(SETTLE_MINUTES), ago(LOOK_BACK_HOURS * 60)];
		const soonDay = addDays(t.day, REMIND_DAYS);
		let sent = 0;
		for (const [rota, rows] of holders(await withTeamSeats(db, ahead))) {
			const told = new Map(rows.map((s) => [s.id, toldAt(puts, s.id, heldFor(s, rota), rota)]));
			const due = rows.filter((s) => {
				const at = told.get(s.id) ?? '';
				return s.date.slice(0, 10) === soonDay || (at >= oldest && at <= settled);
			});
			if (!due.length) continue;
			for (const card of await teamCards(db, due, rota, t.day)) {
				if (sent >= PER_RUN) return sent;
				const id = rowOf(card.id);
				const at = told.get(id) ?? '';
				// Two days before, one email says it all: being put on that late is not a second one.
				if (card.date.slice(0, 10) === soonDay) {
					if (at > settled) continue;
					if (await send(run, rota, card, { soon: true, ref: id })) sent++;
				} else if (!card.confirmed && !(await reminded(run, rota, id, at))) {
					if (await send(run, rota, card, { soon: false, ref: `${id}:${at}` })) sent++;
				}
			}
		}
		return sent;
	} catch (e) {
		console.error('[team place mail] did not run', (e as Error).name);
		return 0;
	}
}

export const placeTitle = (n: PlaceNote): string =>
	n.kind === 'ask' ? `Will you be there ${shortDay(n.day)}?` : `You are on ${shortDay(n.day)}`;
