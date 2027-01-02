// "They are told in the hub now, and by email in about 15 minutes.": what a leader reads right after
// they put somebody on a job or take them off one, so nobody texts people the hub has told already,
// or waits on a message that never went. One short sentence: it stands in a message that is gone in
// 8 seconds, on a phone too. It only reads, and says what really happens:
//   AV and Creative   on or off: the note in For you (schedule-notices.ts), which a phone with
//                     notices on shows, and "Your Sunday changed" (sunday-mail.ts)
//   an added team     put on: "You are on ..." (team-place-mail.ts). Taken off: nothing
//   the band          nothing now: the week's own emails ask (band-mail.ts)
// It never says why an email does not go out: that choice is the person's own (`canEmail`).
import { churchTime, isQuiet } from '#lib/push-rules.js';
import { listWords } from '#lib/pco-extras.js';
import { NOT_NEEDED } from '#lib/rota-types.js';
import { isSlotKey, slotTeam } from '#lib/slots.js';
import { addDays, getService, listPeople } from './db.js';
import { stopKey } from './mail-optout.js';
import { emailSpeed, kindOn, startRun, type MemberMailEnv, type Run } from './member-mail.js';
import { signInTimes } from './roles-screen.js';
import { SETTLE_MINUTES } from './sunday-mail.js';
import { emailHours, REMIND_DAYS } from './team-place-mail.js';

export interface SeatChange {
	person: string;
	/** Put on; false is taken off. */
	on: boolean;
}

/** One person, and the two ways the hub reaches them. */
export interface Heard {
	person: string;
	hub: boolean;
	mail: boolean;
}

/** One place changing hands: who was on it, and who is now ('' nobody, "Not needed" neither). */
export const swapped = (was: string, now: string): SeatChange[] => [
	...(now && now !== NOT_NEEDED ? [{ person: now, on: true }] : []),
	...(was && was !== NOT_NEEDED ? [{ person: was, on: false }] : [])
];

const TELL = 'so tell them yourself';
export const NOT_TOLD = `The hub does not tell them, ${TELL}.`;
const count = (n: number) => (n === 2 ? 'Both' : `All ${n}`);

/** The sentence for these people. `wait` is when an email goes: "in about 15 minutes". */
export function toldWords(list: readonly Heard[], wait: string): string {
	const told = list.filter((p) => p.hub || p.mail);
	const not = list.filter((p) => !p.hub && !p.mail);
	if (!told.length) return list.length ? NOT_TOLD : '';
	const names = (of: readonly Heard[]) => listWords(of.map((p) => p.person));
	const are = (of: readonly Heard[]) => `${names(of)} ${of.length === 1 ? 'is' : 'are'}`;
	if (not.length)
		return `${are(told)} told. ${are(not)} not, so tell ${not.length === 1 ? names(not) : 'them'} yourself.`;
	const who = list.length === 1 ? 'They are' : `${count(list.length)} are`;
	if (told.every((p) => p.hub && p.mail))
		return `${who} told in the hub now, and by email ${wait}.`;
	if (told.every((p) => p.hub && !p.mail)) return `${who} told in the hub, but not by email.`;
	if (told.every((p) => !p.hub)) return `${who} told by email ${wait}.`;
	return `${who} told, in the hub or by email.`;
}

/** The band: a new seat waits on their schedule until the week's own email asks. */
export const bandWords = (changes: readonly SeatChange[]): string =>
	changes.every((c) => c.on)
		? 'The hub sends them no note now, so tell them if it is soon.'
		: NOT_TOLD;

export type ToldEnv = MemberMailEnv & { MAIL_ROTA?: string };

/** Would the email about this change reach them soon? One kind a team, as the pull sends it. */
async function mailed(run: Run, team: string, date: string, person: string): Promise<boolean> {
	const added = team !== 'av' && team !== 'creative';
	// Off the Roster: what opens up after somebody left is not news to them (sunday-mail.ts).
	const row = run.people.find((p) => stopKey(p.rota) === stopKey(person));
	if (row?.status === 'Not on rota') return false;
	const soon = date === addDays(churchTime(run.now).day, REMIND_DAYS);
	const speed = await emailSpeed(run, {
		kind: added ? 'team-place' : 'rota',
		person,
		setting: added && soon ? 'sunday' : 'rota',
		guardian: 'copy'
	});
	return speed === 'instant';
}

/**
 * The sentence for the change just written, or '' when there is nobody to tell but the leader who
 * made it. Never throws: the change is in, and a toast without this is still true.
 */
export async function toldAfter(
	db: D1Database,
	env: ToldEnv,
	i: {
		team: string;
		/** The day of the service, YYYY-MM-DD. */
		date: string;
		changes: readonly SeatChange[];
		/** The names and keys the leader goes by: what they did to themself is no news. */
		me: readonly string[];
	},
	now = new Date()
): Promise<string> {
	const mine = new Set(i.me.filter(Boolean).map(stopKey));
	const changes = i.changes.filter((c) => c.person && !mine.has(stopKey(c.person)));
	const day = i.date.slice(0, 10);
	if (!changes.length || day < churchTime(now).day) return '';
	if (i.team === 'band') return bandWords(changes);
	try {
		const added = i.team !== 'av' && i.team !== 'creative';
		const [run, people, signIns] = await Promise.all([
			kindOn(env, env.MAIL_ROTA) ? startRun(db, env, now) : null,
			listPeople(db),
			signInTimes(db)
		]);
		const list = await Promise.all(
			changes.map(async ({ person, on }): Promise<Heard> => {
				if (added && !on) return { person, hub: false, mail: false };
				const row = people.find((p) => stopKey(p.rota) === stopKey(person));
				return {
					person,
					// Somebody who never signed in has a note nobody opens. Off the Roster they were picked
					// from the accounts, so they have one.
					hub: !row || signIns.has(row.email.trim().toLowerCase()),
					mail: !!run && (await mailed(run, i.team, day, person))
				};
			})
		);
		// Held overnight, an email goes with the first run of the morning.
		const then = new Date(now.getTime() + SETTLE_MINUTES * 60_000);
		const held = added ? !emailHours(then) : isQuiet(then);
		return toldWords(list, held ? 'in the morning' : `in about ${SETTLE_MINUTES} minutes`);
	} catch (e) {
		console.error('[told] could not work out who hears', (e as Error).name);
		return '';
	}
}

/**
 * The same for one place of a row that `by` has just filled, changed or emptied, with the day read
 * from the row: what every page's own write of a place answers beside "saved" (`told`).
 */
export async function seatTold(
	d: { db: D1Database; env: unknown },
	by: string,
	i: { id: string; slot: string; was: string; now: string }
): Promise<string> {
	const row = isSlotKey(i.slot) ? await getService(d.db, i.id).catch(() => null) : null;
	if (!row) return '';
	return toldAfter(d.db, d.env as ToldEnv, {
		team: slotTeam(i.slot),
		date: row.date,
		changes: swapped(i.was.trim(), i.now.trim()),
		me: [by]
	});
}
