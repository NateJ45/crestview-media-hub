// Module 8, Try something new: at most one invitation on a phone, two on desktop, for a job or
// team the person is not on, and only where the team is short (open Sundays in the next 8 weeks,
// or a coordinator marked "Looking for people"). Pure; the facts come from
// src/lib/server/invites.ts as counts, keys and words.
//
// Never: a job the person already does, a youth person, Worship (not a key), a live run, the
// newcomer's first two weeks after their first Sunday, anything while tours are off, an
// invitation put away with "Not now" in the last 12 weeks. Calm: no countdown, no red, a plain
// "Thanks, a coordinator will be in touch" after "I'm interested" for two weeks.
import {
	DEFAULT_OPEN_LINE,
	INTERESTED_SHOW_DAYS,
	INVITE_KEYS,
	NOT_NOW_WEEKS,
	fillTokens,
	type InviteKey
} from '#lib/invites.js';
import type { InviteCard, InviteFacts, ModuleDef } from './types.js';

const DAY_MS = 86_400_000;
/** Cards on desktop; a phone draws the first only (the page hides the rest below 640px). */
export const MAX_INVITES = 2;

const PERSONAS = ['av', 'creative', 'social', 'avCreative'];

/** Is "Not now" still holding this invitation back? */
export function putAway(notNowAt: string | undefined, now: Date): boolean {
	if (!notNowAt) return false;
	const t = Date.parse(notNowAt);
	return Number.isFinite(t) && now.getTime() < t + NOT_NOW_WEEKS * 7 * DAY_MS;
}

/** The keys that may be offered fresh, in the order they are offered. */
export function inviteKeysFor(f: InviteFacts, now: Date): InviteKey[] {
	const taken = new Set<InviteKey>([...f.mine, ...f.interested.map((i) => i.key)]);
	return INVITE_KEYS.filter((k) => !taken.has(k))
		.filter((k) => (f.open[k] ?? 0) > 0 || f.looking.includes(k))
		.filter((k) => !putAway(f.notNow[k], now))
		.map((k, i) => ({ k, i }))
		.sort(
			(a, b) =>
				+f.looking.includes(b.k) - +f.looking.includes(a.k) ||
				(f.open[b.k] ?? 0) - (f.open[a.k] ?? 0) ||
				a.i - b.i
		)
		.map((x) => x.k);
}

function card(f: InviteFacts, key: InviteKey, state: InviteCard['state']): InviteCard {
	const w = f.words[key];
	const n = f.open[key] ?? 0;
	const fill = (s: string) => fillTokens(s, { openSundays: n });
	const open = n > 0 ? fill(w.open || DEFAULT_OPEN_LINE) : '';
	return {
		key,
		name: w.name,
		text: fill(w.text),
		time: fill(w.time),
		need: fill(w.need),
		why: fill(w.why),
		learn: fill(w.learn),
		openLine: open || null,
		state
	};
}

export const invite: ModuleDef = {
	id: 'invite',
	build({ person, now, data }, persona) {
		const f = data.invite;
		if (!f || data.live || data.welcome || data.toursOff) return null;
		if (!PERSONAS.includes(persona)) return null;
		if (person.teams.some((t) => t.team === 'youth')) return null;
		if (f.quietUntil && data.today <= f.quietUntil) return null;
		const cutoff = now.getTime() - INTERESTED_SHOW_DAYS * DAY_MS;
		const thanks = f.interested
			.filter((i) => Date.parse(i.at) > cutoff)
			.map((i) => card(f, i.key, 'thanks'));
		const fresh = inviteKeysFor(f, now).map((k) => card(f, k, 'invite'));
		const cards = [...thanks, ...fresh].slice(0, MAX_INVITES);
		return cards.length ? { kind: 'invite', cards } : null;
	}
};
