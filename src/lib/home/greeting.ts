// Module 1, Greeting: a time-of-day hello, the person's first name and one line of where things
// stand. Always drawn. Pure.
import { plural } from '#lib/format.js';
import { CHURCH_TZ } from '#lib/service-status.js';
import { daysBetween, dayDate, timeWords } from '#lib/team.js';
import { hasSundays } from './persona.js';
import type { HomeInput, ModuleDef, Persona } from './types.js';

/** "Good morning", "Good afternoon" or "Good evening" by the church clock. */
export function helloFor(now: Date): string {
	const hour = Number(
		new Intl.DateTimeFormat('en-US', { hour: 'numeric', hour12: false, timeZone: CHURCH_TZ })
			.format(now)
			.replace(/\D/g, '')
	);
	const h = hour === 24 ? 0 : hour;
	return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
}

const first = (rota: string) => rota.trim().split(/\s+/)[0] ?? '';

function jobsWords(roles: readonly string[]): string {
	const r = [...new Set(roles)];
	return r.length > 1 ? `${r.slice(0, -1).join(', ')} and ${r[r.length - 1]}` : (r[0] ?? '');
}

/** The one line under the hello. Calm: nothing here is a gap or a count of what is undone. */
export function greetingLine(i: HomeInput, persona: Persona): string {
	const { data, person } = i;
	if (data.live) return 'A service is on now.';
	if (data.welcome) return 'Glad you are here. Take your time, it is all below.';
	const n = data.next;
	if (n) {
		const days = daysBetween(data.today, n.date.slice(0, 10));
		if (n.shadow) {
			const when = days <= 0 ? 'today' : days === 1 ? 'tomorrow' : `on ${dayDate(n.date)}`;
			return `You're watching ${n.roles[0] ?? 'a Sunday'} ${when}.`;
		}
		if (days <= 7) {
			const when = days <= 0 ? 'today' : days === 1 ? 'tomorrow' : `on ${dayDate(n.date)}`;
			const at = n.time ? `, ${timeWords(n.time)}` : '';
			return `You're on ${jobsWords(n.roles)} ${when}${at}.`;
		}
	}
	if (!hasSundays(person) && persona !== 'coordinator' && persona !== 'other') {
		// A social poster, or a youth creator: the desk is their week.
		if (data.deskPosts > 0) return `${plural(data.deskPosts, 'post')} on the desk this week.`;
		return 'The desk is quiet this week.';
	}
	return 'Nothing on for you this week.';
}

export const greeting: ModuleDef = {
	id: 'greeting',
	build(i, persona) {
		return {
			kind: 'greeting',
			hello: helloFor(i.now),
			name: first(i.person.rota),
			line: greetingLine(i, persona),
			welcome: i.data.welcome
		};
	}
};
