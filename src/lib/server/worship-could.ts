// Who could take a band seat or sing on a choir Sunday, checked when somebody picks and again when the
// email goes (worship-cover.ts, suggested-asks.ts). Apart from worship-cover.ts because the email's side
// must not load `cloudflare:workers`: half the hub imports it, specs included. Read only.
import { coverPeople } from './band-member.js';
import { bandServiceDate } from './band-rota.js';
import { choirCover } from './choir.js';
import { bandPlace, choirPlaces, isServing, servingThen } from './serving-then.js';

export interface Could {
	person: string;
	first: string;
	label: string;
}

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
