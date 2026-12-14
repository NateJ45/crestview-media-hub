// The hub's rules for people under 18: one module every feature asks (docs/REFERENCE.md "Under 18s").
// Pure, no bindings, safe in the browser. The records live in D1 and are read only through
// src/lib/server/minors.ts. A person is under 18 up to and including the month in which they
// turn 18 (the hub holds no date of birth), and stops being so on the first of the next month.
import { serviceName } from './catalog.js';
import { NOT_NEEDED, type Service } from '#lib/rota-types.js';
import { parseSlot, serviceSlots, slotTeam } from '#lib/slots.js';

/** `YYYY-MM`, the month in which the person turns 18. */
export type Turns18 = string;

export const CONSENT_SCOPES = ['team', 'website', 'social'] as const;
export type ConsentScope = (typeof CONSENT_SCOPES)[number];
export const CONSENT_WORDS: Record<ConsentScope, string> = {
	team: 'Team area',
	website: 'Church website',
	social: 'Social media'
};

/** `null` = nobody has recorded an answer. Only `true` is consent. */
export type Answer = boolean | null;
export const answerWords = (a: Answer) =>
	a === true ? 'Agreed' : a === false ? 'Not agreed' : 'Not recorded';

export const GUARDIAN_LIMITS = { name: 80, relationship: 40, phone: 40, email: 120 } as const;
/** How far ahead a "turns 18" month may be (nobody on the team is younger than eight). */
export const MAX_YEARS_AHEAD = 10;

const monthOf = (isoDay: string) => isoDay.slice(0, 7);

export const isTurns18 = (v: unknown): v is Turns18 =>
	typeof v === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(v);

/** Under 18 on `today` (`YYYY-MM-DD`, church time)? */
export const isUnder18 = (turns18: Turns18, today: string): boolean => monthOf(today) <= turns18;

/** A month that may be recorded: not already over, and not absurdly far off. */
export function validTurns18(v: unknown, today: string): v is Turns18 {
	if (!isTurns18(v) || !isUnder18(v, today)) return false;
	return Number(v.slice(0, 4)) - Number(today.slice(0, 4)) <= MAX_YEARS_AHEAD;
}

export function monthWords(turns18: Turns18): string {
	const [y, m] = turns18.split('-').map(Number);
	return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString('en-US', {
		month: 'long',
		year: 'numeric',
		timeZone: 'UTC'
	});
}

/** The same person: rota names compare without case or outer spaces. */
export const minorKey = (name: string) => name.trim().toLowerCase();

/** Contact sharing is off and locked for an under-18 until a guardian's agreement is recorded. */
export const contactLocked = (minor: { sharing: Answer } | null | undefined): boolean =>
	!!minor && minor.sharing !== true;

/** A photo of them is shown in the team area unless "team area" was answered no. */
export const teamPhotoAllowed = (minor: { team: Answer } | null | undefined): boolean =>
	!minor || minor.team !== false;

// ---------- words that name someone ----------

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Does `text` use one of these names as a whole word? `anyCase` for someone known to be in the
 * picture; otherwise the name must be written as a name (so "we will sing" is not "Will").
 */
export function namesAny(text: string, names: readonly string[], anyCase = false): boolean {
	return names.some((n) => {
		const name = n.trim();
		if (name.length < 2) return false;
		return new RegExp(
			`(?<![\\p{L}\\p{N}])${escape(name)}(?![\\p{L}\\p{N}])`,
			anyCase ? 'iu' : 'u'
		).test(text);
	});
}

/** The names that mean this person: rota name, full name, its first word, display name. */
export function namesOf(rota: string, full = '', display = ''): string[] {
	const first = full.trim().split(/\s+/)[0] ?? '';
	return [...new Set([rota, full, first, display].map((s) => s.trim()).filter(Boolean))];
}

// ---------- supervision prompts ----------

// A prompt for a person to decide about, never a block and never a statement of policy.

export interface SupervisionFlag {
	date: string;
	kind: 'booth' | 'pair' | 'event';
	/** The under-18s concerned, and (pairing) the other person. */
	people: string[];
	/** An event prompt: the event's id, for the link to its crew. */
	event?: string;
	text: string;
	/** Stable key for lists. */
	key: string;
}

const SERVICE_GROUPS: { label: string; part: 'trad' | 'cont' }[] = [
	{
		get label() {
			return serviceName('Traditional');
		},
		part: 'trad'
	},
	{
		get label() {
			return serviceName('Contemporary');
		},
		part: 'cont'
	}
];

const joined = (names: string[]) =>
	names.length < 2 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;

export interface SupervisionInput {
	/** Names (any case) of everyone under 18 on that date. */
	isMinor: (name: string, date: string) => boolean;
	services: readonly Pick<Service, 'date' | 'slots' | 'away'>[];
	/** Planned first Sundays with their buddy. */
	plans: readonly { date: string; person: string; buddy: string }[];
	/**
	 * Events off the Sunday grid (src/lib/server/events.ts) with who holds a place. A worship band
	 * member off the rota (`guest:` key) is never marked under 18, so counts as the adult there.
	 */
	events?: readonly { id: string; title: string; date: string; people: string[] }[];
	/** How a date is written. */
	day: (iso: string) => string;
}

/**
 * Two checks. Booth: a service where someone under 18 is on the rota and nobody on it for that
 * service is an adult (including being the only one). Pairing: a first Sunday where the pair is
 * one adult and one under-18, or two under-18s.
 */
export function supervisionFlags(q: SupervisionInput): SupervisionFlag[] {
	const out: SupervisionFlag[] = [];
	for (const s of q.services) {
		const away = new Set(s.away.map(minorKey));
		for (const group of SERVICE_GROUPS) {
			const there = [
				...new Set(
					serviceSlots(s.slots)
						// An AV seat for the whole date is in the booth at both services.
						.filter((k) => {
							const part = parseSlot(k)?.part;
							return part === group.part || (part === 'day' && slotTeam(k) === 'av');
						})
						.map((k) => (s.slots[k] ?? '').trim())
						.filter((n) => n && n !== NOT_NEEDED && !away.has(minorKey(n)))
				)
			];
			if (!there.length || !there.every((n) => q.isMinor(n, s.date))) continue;
			out.push({
				date: s.date,
				kind: 'booth',
				people: there,
				key: `booth:${s.date}:${group.label}`,
				text:
					there.length === 1
						? `${q.day(s.date)}, ${group.label}: ${there[0]} is under 18 and is the only name on the rota.`
						: `${q.day(s.date)}, ${group.label}: everyone on the rota is under 18 (${joined(there)}).`
			});
		}
	}
	for (const p of q.plans) {
		if (!p.buddy) continue;
		const a = q.isMinor(p.person, p.date);
		const b = q.isMinor(p.buddy, p.date);
		if (!a && !b) continue;
		out.push({
			date: p.date,
			kind: 'pair',
			people: [p.person, p.buddy],
			key: `pair:${p.date}:${minorKey(p.person)}`,
			text:
				a && b
					? `${q.day(p.date)}, first Sunday: ${p.person} and ${p.buddy} are paired, and both are under 18.`
					: `${q.day(p.date)}, first Sunday: ${p.person} and ${p.buddy} are paired one to one, one of them under 18.`
		});
	}
	// Events: the same rule as the booth, over the whole crew. Names stay as the rota has them;
	// the list is for minors.read pages only.
	for (const e of q.events ?? []) {
		const there = e.people.filter((n) => n.trim());
		if (!there.length || !there.every((n) => q.isMinor(n, e.date))) continue;
		out.push({
			date: e.date,
			kind: 'event',
			people: there,
			event: e.id,
			key: `event:${e.id}`,
			text:
				there.length === 1
					? `${q.day(e.date)}, ${e.title}: ${there[0]} is under 18 and is the only one on the crew.`
					: `${q.day(e.date)}, ${e.title}: everyone on the crew is under 18 (${joined(there)}).`
		});
	}
	return out.sort((x, y) => x.date.localeCompare(y.date) || x.key.localeCompare(y.key));
}

/** The flags that concern one person. */
export const flagsFor = (flags: readonly SupervisionFlag[], person: string): SupervisionFlag[] =>
	flags.filter((f) => f.people.some((n) => minorKey(n) === minorKey(person)));
