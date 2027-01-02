// "They are told in the hub now, and an email follows in about 15 minutes.": what a leader reads
// right after they put somebody on a job or take them off one, so nobody texts people the hub has
// told already, or waits on a message that never went. It only reads, and says what really happens:
//   AV and Creative   on or off: the note in For you (schedule-notices.ts), which a phone with
//                     notices on shows, and "Your Sunday changed" (sunday-mail.ts)
//   an added team     put on: "You are on ..." (team-place-mail.ts). Taken off: nothing
//   the band          nothing now: the week's own emails ask (band-mail.ts)
// It never says why an email does not go out: that choice is the person's own (`canEmail`).
import { churchTime, isQuiet } from '#lib/push-rules.js';
import { listWords } from '#lib/pco-extras.js';
import { addDays, listPeople } from './db.js';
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
	const one = list.length === 1;
	const who = one ? 'They are' : `${count(list.length)} are`;
	if (told.every((p) => p.hub && p.mail))
		return `${who} told in the hub now, and ${one ? 'an email follows' : 'emails follow'} ${wait}.`;
	if (told.every((p) => p.hub && !p.mail))
		return `${who} told in the hub, and on their ${one ? 'phone' : 'phones'} if they turned that on. No email goes out now.`;
	if (told.every((p) => !p.hub))
		return one ? `An email to them goes out ${wait}.` : `Emails to them go out ${wait}.`;
	return `${who} told, in the hub or by email.`;
}

/** The band: a new seat waits on their schedule until the week's own email asks. */
export const bandWords = (changes: readonly SeatChange[]): string =>
	changes.every((c) => c.on)
		? `It is on their ${changes.length === 1 ? 'schedule' : 'schedules'} now. No note goes out, ${TELL} if it is soon.`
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
