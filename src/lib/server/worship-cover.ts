// Who could take a band seat or a choir Sunday instead (docs/REFERENCE.md "Band and choir: I can't"). One door
// for the list a person picks from, the check of what they picked, and the check again when the
// email goes: someone who can do that part, is not away, is not serving at that time on any team and
// has not answered. The person only ever sees first names behind opaque keys. Read only.
import { env } from 'cloudflare:workers';
import {
	backWords,
	followUpWords,
	notAskedWords,
	willAskWords,
	type CoverChoices,
	type WorshipAsk
} from '#lib/cant-words.js';
import { parseServiceKey } from '#lib/band.js';
import { coverPeople, heldSeat } from './band-member.js';
import { bandFirst, guestNames } from './band-names.js';
import { bandServiceDate } from './band-rota.js';
import { choirCover, isOnChoir } from './choir.js';
import { bandPlace, choirPlaces, isServing, servingThen } from './serving-then.js';
import { asksOn, willAsk, type AskEnv } from './suggested-asks.js';
import { personKeyOf } from './teams-screen.js';
import { askedFor } from './worship-asks.js';

interface Could {
	person: string;
	first: string;
	label: string;
}

const askEnv = () => env as unknown as AskEnv;
const salt = () => env.BETTER_AUTH_SECRET ?? '';

/** People who can do a band part on their own: somebody still learning it is not asked. */
export async function bandCould(
	db: D1Database,
	serviceKey: string,
	positionId: string,
	except: string
): Promise<Could[]> {
	const people = await coverPeople(db, serviceKey, positionId, except);
	const place = bandPlace(serviceKey);
	const date = await bandServiceDate(db, serviceKey);
	if (!people.length || !place || !date) return [];
	const then = await servingThen(db, date, [place]);
	return people
		.filter((p) => p.level !== 'learning' && !isServing(then, p.rota))
		.map((p) => ({ person: p.rota, first: p.first, label: p.label }));
}

/** People on the choir who could sing that day: free then, and with no answer of their own yet. */
export async function choirCould(db: D1Database, date: string, except: string): Promise<Could[]> {
	const list = await choirCover(db, date, except);
	if (!list.length) return [];
	const then = await servingThen(db, date, choirPlaces);
	return list.filter((p) => !isServing(then, p.person));
}

async function couldFor(db: D1Database, who: string, ask: WorshipAsk): Promise<Could[]> {
	if (!who) return [];
	if (ask.kind === 'choir') return (await isOnChoir(db, who)) ? choirCould(db, ask.date, who) : [];
	const seat = parseServiceKey(ask.serviceKey) ? await heldSeat(db, who, ask.serviceKey) : null;
	return seat ? bandCould(db, ask.serviceKey, seat.position_id, who) : [];
}

/** First names; two that match take the longer label, and a number when that matches too. */
function labels(list: Could[]): string[] {
	const twins = (f: (c: Could) => string, c: Could) => list.filter((x) => f(x) === f(c)).length > 1;
	const seen = new Map<string, number>();
	return list.map((c) => {
		if (!twins((x) => x.first, c)) return c.first;
		if (!twins((x) => x.label, c)) return c.label;
		const n = (seen.get(c.label) ?? 0) + 1;
		seen.set(c.label, n);
		return `${c.label} (${n})`;
	});
}

/** Does a suggestion send an email today: both band switches, a sender, and a leader's own switch. */
export const coverAsksOn = (
	db: D1Database,
	kind: WorshipAsk['kind'],
	e: AskEnv = askEnv()
): Promise<boolean> => asksOn(db, e, kind);

/** The list for the form: only for the person's own seat, or their own place on the choir. */
export async function coverChoices(
	db: D1Database,
	who: string,
	ask: WorshipAsk
): Promise<CoverChoices> {
	const [list, asks] = await Promise.all([couldFor(db, who, ask), coverAsksOn(db, ask.kind)]);
	const words = labels(list);
	return {
		asks,
		people: await Promise.all(
			list.map(async (c, i) => ({ key: await personKeyOf(salt(), c.person), label: words[i] }))
		)
	};
}

/**
 * The person behind a posted pick, while they are still on the list; null when none was picked, and
 * `gone` when they no longer can.
 */
export async function pickedCover(
	db: D1Database,
	who: string,
	ask: WorshipAsk,
	key: string
): Promise<{ person: string; first: string } | 'gone' | null> {
	if (!key) return null;
	for (const c of await couldFor(db, who, ask))
		if ((await personKeyOf(salt(), c.person)) === key) return c;
	return 'gone';
}

type Picked = Awaited<ReturnType<typeof pickedCover>>;

/**
 * What became of the suggestion, for the words after "I can't"; '' when there was none. `told` is
 * false for a page from before the form said they would be asked: then they are not.
 */
export async function pickNote(
	db: D1Database,
	who: string,
	ask: WorshipAsk,
	picked: Picked,
	told: boolean,
	e: AskEnv = askEnv()
): Promise<string> {
	if (!picked) return '';
	if (picked === 'gone') return notAskedWords();
	const place = ask.kind === 'band' ? (await heldSeat(db, who, ask.serviceKey))?.position_id : '';
	const ref = ask.kind === 'band' ? ask.serviceKey : ask.date;
	const will =
		told &&
		place !== undefined &&
		(await willAsk(db, e, { kind: ask.kind, person: picked.person, ref, place }));
	return will ? willAskWords([picked.first]) : followUpWords([picked.first]);
}

/** Who had already been asked when the person came back, for the words after their Undo. */
export async function askedBefore(db: D1Database, who: string, ask: WorshipAsk): Promise<string> {
	const ref = ask.kind === 'band' ? ask.serviceKey : ask.date;
	const people = await askedFor(db, ask.kind, ref, who);
	if (!people.length) return '';
	const names = await guestNames(db, people);
	return backWords(people.map((p) => bandFirst(names, p)));
}
