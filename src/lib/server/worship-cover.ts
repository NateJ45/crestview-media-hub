// Who could take a band seat or a choir Sunday instead (docs/REFERENCE.md "Band and choir: I can't"). One door
// for the list a person picks from, the check of what they picked, and the check again when the
// email goes: someone who can do that part, is not away and is not already on it or answered. The
// person only ever sees first names behind opaque keys. Read only.
import { env } from 'cloudflare:workers';
import type { CoverChoices, WorshipAsk } from '#lib/cant-words.js';
import { parseServiceKey } from '#lib/band.js';
import { bandEmailsOn, type BandMailEnv } from './band-mail.js';
import { coverPeople, heldSeat } from './band-member.js';
import { bandOn } from './band-rota.js';
import { choirCover, isOnChoir } from './choir.js';
import { readControls } from './email-controls.js';
import { getHubSettings } from './hub-settings.js';
import { mailTransport } from './mail.js';
import { personKeyOf } from './teams-screen.js';

interface Could {
	person: string;
	first: string;
	label: string;
}

const salt = () => env.BETTER_AUTH_SECRET ?? '';

/** People who can do a band part on their own: somebody still learning it is not asked. */
export async function bandCould(
	db: D1Database,
	serviceKey: string,
	positionId: string,
	except: string
): Promise<Could[]> {
	const people = await coverPeople(db, serviceKey, positionId, except);
	return people
		.filter((p) => p.level !== 'learning')
		.map((p) => ({ person: p.rota, first: p.first, label: p.label }));
}

async function couldFor(db: D1Database, who: string, ask: WorshipAsk): Promise<Could[]> {
	if (!who) return [];
	if (ask.kind === 'choir') return (await isOnChoir(db, who)) ? choirCover(db, ask.date, who) : [];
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
export async function coverAsksOn(
	db: D1Database,
	kind: WorshipAsk['kind'],
	e: BandMailEnv = env as unknown as BandMailEnv
): Promise<boolean> {
	if (!bandEmailsOn(e) || mailTransport(e) !== 'api') return false;
	const [settings, controls] = await Promise.all([getHubSettings(db), readControls(db)]);
	return bandOn(settings) && controls[kind === 'band' ? 'band-cover' : 'choir-cover'].enabled;
}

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

/** The words after "I can't", with what became of the suggestion. */
export function cantSaid(
	base: string,
	picked: Awaited<ReturnType<typeof pickedCover>>,
	asks: boolean
): string {
	if (!picked) return base;
	if (picked === 'gone')
		return `${base} The person you picked is not free any more, so nobody was asked.`;
	return asks ? `${base} ${picked.first} will be asked.` : base;
}
