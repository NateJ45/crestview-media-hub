// The draft rota helper's rules (docs/REFERENCE.md "Draft rota helper"): who could fill each open job over
// a range of Sundays, with the reasons and a runner-up. A preview only; nothing here writes.
// Pure and deterministic: the same rota in gives the same plan out, whatever order the lists
// arrive in. Tested in rota-draft.spec.ts.
//
// Never (a person is left out): not on the rota, not Trained or Training for the job, past their
// last date, away that day, already on that row (so never two places in one service), a service
// the Roster says they do not do, or already at their "up to N a month".
//
// Order among the rest, each rule only breaking ties left by the one above:
//   1. Trained before still learning.
//   2. A service that is not just their backup.
//   3. Not a Sunday of the month they asked to be left off.
//   4. Rested: not on the Sunday before or after (twice as heavy if they asked).
//   5. Not beside someone they asked not to serve with.
//   6. A new volunteer with their buddy, and a buddy with their newcomer.
//   7. Fewest Sundays over the last quarter and this plan.
//   8. Longest since they served.
//   9. A favourite job or someone they like serving with, then the name.
//
// Then, one Sunday at a time (the Sheet's `af_balanceJobs_`): two people the plan has just put on
// trade jobs when that evens out who has done which. Who serves never changes, nobody already on
// the rota moves, and nobody is traded off a favourite job, into a backup service or into a job
// they are still learning.
import { jobKeyOf, jobName, jobNamed } from '#lib/catalog.js';
import { serviceName } from './catalog.js';
import type { Person, Service, SlotKey, Training } from '#lib/rota-types.js';
import { SLOT_INFO } from '#lib/admin-info.js';
import { onRotaFor, slotTeam } from '#lib/rota-teams.js';
import { allSlots, bySlot, isSlotKey, serviceSlots, trainingJobOf } from '#lib/slots.js';

/** The ranges the page offers, in weeks. */
export const DRAFT_WEEK_CHOICES = [4, 8, 12] as const;
/** How far back "how much have they served lately" looks. */
export const FAIR_DAYS = 91;
const WEEKS = ['1st', '2nd', '3rd', '4th', '5th'];

export interface DraftInput {
	/** Rows from a quarter back to the end of the range, any order. */
	rows: Service[];
	people: Person[];
	training: Training[];
	/** Newcomer (rota name) to buddy (rota name), from the newcomer path's live plans. */
	buddies?: Record<string, string>;
	/** First and last date to fill, inclusive. */
	from: string;
	to: string;
}

export interface Suggestion {
	name: string;
	/** Short sentences, most telling first. */
	reasons: string[];
	/** Still training on this job. */
	learning: boolean;
}

export interface DraftSlot {
	serviceId: string;
	date: string;
	special: boolean;
	note: string;
	slot: SlotKey;
	pick: Suggestion | null;
	next: Suggestion | null;
	/** When nobody fits: why, in words. '' when there is a pick. */
	gap: string;
}

export type Left = 'away' | 'busy' | 'limit' | 'service' | 'gone';

const LEFT_WORDS: Record<Left, [string, string]> = {
	away: ['is away', 'are away'],
	busy: ['is already on that day', 'are already on that day'],
	limit: ['is at their monthly limit', 'are at their monthly limit'],
	service: ['does not do that service', 'do not do that service'],
	gone: ['has finished on the rota by then', 'have finished on the rota by then']
};

const days = (a: string, b: string) =>
	Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 864e5);
const shift = (iso: string, n: number) =>
	new Date(Date.parse(`${iso}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
const monthName = (iso: string) =>
	new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-US', { month: 'long', timeZone: 'UTC' });
const weekOf = (iso: string) =>
	new Date(`${iso}T12:00:00Z`).getUTCDay() === 0
		? (WEEKS[Math.ceil(Number(iso.slice(8, 10)) / 7) - 1] ?? '')
		: '';
const names = (v: string) =>
	v
		.split(/,|\band\b/)
		.map((s) => s.trim())
		.filter(Boolean);

/** How their Roster "Services" answer fits a service. */
export function fits(answer: string, service: string): 'yes' | 'backup' | 'no' {
	const a = answer.toLowerCase();
	if (a === '' || a.includes('both')) return 'yes';
	const part = a.split(',').find((p) => p.includes(service.toLowerCase()));
	return part ? (part.includes('backup') ? 'backup' : 'yes') : 'no';
}

/** The seats the draft fills: the AV team's, on a row. Creative seats are their own desk's. */
const draftSlots = (row: Service): SlotKey[] =>
	serviceSlots(row.slots).filter((k) => slotTeam(k) === 'av');

/** A whole-day seat is at both services: the poorer of the two answers. */
function fitsSeat(answer: string, service: string): 'yes' | 'backup' | 'no' {
	if (service !== 'Both services') return fits(answer, service);
	const both = [fits(answer, 'Traditional'), fits(answer, 'Contemporary')];
	return both.includes('no') ? 'no' : both.includes('backup') ? 'backup' : 'yes';
}

/** The rota as the plan fills it: who is on each row, and the days each person serves. */
class Board {
	readonly rows: Service[];
	private served = new Map<string, Set<string>>();

	constructor(rows: Service[]) {
		this.rows = [...rows]
			.sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id))
			.map((r) => ({ ...r, slots: { ...r.slots } }));
		for (const r of this.rows)
			for (const k of allSlots(r.slots)) if (r.slots[k]) this.mark(r.slots[k]!, r.date);
	}

	private mark(name: string, date: string) {
		let set = this.served.get(name);
		if (!set) this.served.set(name, (set = new Set()));
		set.add(date);
	}

	place(row: Service, slot: SlotKey, name: string) {
		row.slots[slot] = name;
		this.mark(name, row.date);
	}

	days(name: string): string[] {
		return [...(this.served.get(name) ?? [])].sort();
	}

	/** Everyone holding a job (or learning) on the row. */
	on(row: Service): string[] {
		return [...allSlots(row.slots).map((k) => row.slots[k] ?? ''), row.learning].filter(Boolean);
	}

	away(date: string, name: string): boolean {
		return this.rows.some((r) => r.date === date && r.away.includes(name));
	}
}

interface Candidate {
	person: Person;
	learning: boolean;
	backup: boolean;
	never: boolean;
	rest: number;
	notWith: string;
	buddy: string;
	recent: number;
	/** Days since the last Sunday before this one, null when none in the quarter. */
	since: number | null;
	monthAfter: number;
	liked: string;
	fav: boolean;
}

type Judged = { ok: true; c: Candidate } | { ok: false; why: Left } | null;

function judge(board: Board, input: DraftInput, row: Service, slot: SlotKey, p: Person): Judged {
	if (!onRotaFor(p, slot)) return null;
	const t =
		input.training.find((x) => x.name === p.full) ?? input.training.find((x) => x.name === p.rota);
	const level = t?.[trainingJobOf(slot)];
	if (level !== 'Trained' && level !== 'Training') return null;
	const no = (why: Left): Judged => ({ ok: false, why });
	if (p.until && row.date > p.until) return no('gone');
	if (board.away(row.date, p.rota)) return no('away');
	const here = board.on(row);
	if (here.includes(p.rota)) return no('busy');
	const info = SLOT_INFO[slot];
	const fit = fitsSeat(p.services, info.service);
	if (fit === 'no') return no('service');
	const mine = board.days(p.rota);
	const month = mine.filter((d) => d.slice(0, 7) === row.date.slice(0, 7) && d !== row.date);
	const max = Number.parseInt(p.maxPerMonth, 10);
	// "5" is the check-in's "every Sunday is OK".
	if (max > 0 && max < 5 && month.length >= max) return no('limit');

	const week = weekOf(row.date);
	const running = [shift(row.date, -7), shift(row.date, 7)].some((d) => mine.includes(d));
	const before = mine.filter((d) => d < row.date && days(d, row.date) <= FAIR_DAYS);
	const buddies = input.buddies ?? {};
	const buddy =
		buddies[p.rota] && here.includes(buddies[p.rota])
			? buddies[p.rota]
			: (Object.keys(buddies)
					.sort()
					.find((n) => buddies[n] === p.rota && here.includes(n)) ?? '');
	return {
		ok: true,
		c: {
			person: p,
			learning: level === 'Training',
			backup: fit === 'backup',
			never: !!week && new RegExp(`\\b${week}\\b`, 'i').test(p.prefs.never),
			rest: running ? (p.prefs.notRunning === 'Yes' ? 2 : 1) : 0,
			notWith: names(p.prefs.notWith).find((n) => here.includes(n)) ?? '',
			buddy,
			recent: mine.filter((d) => Math.abs(days(d, row.date)) <= FAIR_DAYS).length,
			since: before.length ? days(before.at(-1)!, row.date) : null,
			monthAfter: month.length + 1,
			liked: names(p.prefs.with).find((n) => here.includes(n)) ?? '',
			fav: jobNamed(p.prefs.fav) === jobKeyOf(info.word)
		}
	};
}

function compare(a: Candidate, b: Candidate): number {
	return (
		Number(a.learning) - Number(b.learning) ||
		Number(a.backup) - Number(b.backup) ||
		Number(a.never) - Number(b.never) ||
		a.rest - b.rest ||
		Number(!!a.notWith) - Number(!!b.notWith) ||
		Number(!!b.buddy) - Number(!!a.buddy) ||
		a.recent - b.recent ||
		(b.since ?? 9999) - (a.since ?? 9999) ||
		Number(b.fav || !!b.liked) - Number(a.fav || !!a.liked) ||
		a.person.rota.localeCompare(b.person.rota)
	);
}

function sinceWords(since: number | null): string {
	if (since === null) return 'Not served in the last three months';
	const w = Math.round(since / 7);
	if (w <= 0) return 'Served a few days before';
	return w === 1 ? 'Last served the week before' : `Last served ${w} weeks before`;
}

/** The sentences shown beside a suggestion. */
function explain(c: Candidate, row: Service, slot: SlotKey): string[] {
	const out = [c.learning ? 'Still learning: put someone trained beside them' : 'Trained'];
	if (c.buddy) out.push(`With their buddy, ${c.buddy}`);
	out.push(sinceWords(c.since));
	const max = Number.parseInt(c.person.maxPerMonth, 10);
	if (max >= 5) out.push('Happy to serve every Sunday');
	else if (max > 0)
		out.push(
			`Asked for up to ${max} a month, this makes ${c.monthAfter} in ${monthName(row.date)}`
		);
	const { service } = SLOT_INFO[slot];
	if (c.backup)
		out.push(
			`${service === 'Both services' ? 'One of the services' : serviceName(service)} is their backup service: check with them`
		);
	if (c.never) out.push(`Asked not to serve ${weekOf(row.date)} Sundays`);
	if (c.rest)
		out.push(c.rest > 1 ? 'Two weeks running, which they asked to avoid' : 'Two weeks running');
	if (c.notWith) out.push(`Asked not to serve with ${c.notWith}`);
	if (c.liked) out.push(`Likes serving with ${c.liked}`);
	if (c.fav) out.push('Their favourite job');
	return out;
}

const suggestion = (c: Candidate, row: Service, slot: SlotKey): Suggestion => ({
	name: c.person.rota,
	reasons: explain(c, row, slot),
	learning: c.learning
});

function gapWords(job: string, left: Left[]): string {
	if (!left.length) return `Nobody on the rota is trained or training for ${job} yet.`;
	const parts = (Object.keys(LEFT_WORDS) as Left[]).flatMap((k) => {
		const n = left.filter((x) => x === k).length;
		return n ? [`${n} ${LEFT_WORDS[k][n === 1 ? 0 : 1]}`] : [];
	});
	return `Of those who can do ${job}: ${parts.join(', ')}.`;
}

function candidates(
	board: Board,
	input: DraftInput,
	people: Person[],
	row: Service,
	slot: SlotKey
): { fit: Candidate[]; left: Left[] } {
	const fit: Candidate[] = [];
	const left: Left[] = [];
	for (const p of people) {
		const j = judge(board, input, row, slot, p);
		if (!j) continue;
		if (j.ok) fit.push(j.c);
		else left.push(j.why);
	}
	return { fit: fit.sort(compare), left };
}

/** How often each person has had each job: "name|slot" to a count. */
type JobCounts = Map<string, number>;

function countJob(counts: JobCounts, name: string, slot: SlotKey) {
	counts.set(`${name}|${slot}`, (counts.get(`${name}|${slot}`) ?? 0) + 1);
}

/** Trade jobs between this Sunday's picks (see the top of the file). Changes `done` and the row. */
function balanceJobs(
	board: Board,
	input: DraftInput,
	row: Service,
	done: DraftSlot[],
	counts: JobCounts
) {
	const times = (name: string, slot: SlotKey) => counts.get(`${name}|${slot}`) ?? 0;
	for (let i = 0; i < done.length; i++) {
		for (let j = i + 1; j < done.length; j++) {
			const one = done[i];
			const two = done[j];
			if (!one.pick || !two.pick || one.pick.learning || two.pick.learning) continue;
			const a = input.people.find((p) => p.rota === one.pick!.name)!;
			const b = input.people.find((p) => p.rota === two.pick!.name)!;
			if (
				times(a.rota, two.slot) + times(b.rota, one.slot) >=
				times(a.rota, one.slot) + times(b.rota, two.slot)
			)
				continue;
			const x = one.slot;
			const y = two.slot;
			const favourite = (p: Person, slot: SlotKey) =>
				jobNamed(p.prefs.fav) === jobKeyOf(SLOT_INFO[slot].word);
			const backup = (p: Person, slot: SlotKey) =>
				fitsSeat(p.services, SLOT_INFO[slot].service) === 'backup';
			if (favourite(a, x) || favourite(b, y) || backup(a, x) || backup(b, y)) continue;
			// Free both jobs so each can be judged for the other's.
			row.slots[x] = '';
			row.slots[y] = '';
			const aThere = judge(board, input, row, y, a);
			const bThere = judge(board, input, row, x, b);
			if (aThere?.ok && bThere?.ok && ![aThere.c, bThere.c].some((c) => c.learning || c.backup)) {
				const [wasOne, wasTwo] = [one.pick, two.pick];
				one.pick = suggestion(bThere.c, row, x);
				two.pick = suggestion(aThere.c, row, y);
				if (one.next?.name === b.rota) one.next = { ...wasOne, reasons: explain(aThere.c, row, y) };
				if (two.next?.name === a.rota) two.next = { ...wasTwo, reasons: explain(bThere.c, row, x) };
			}
			row.slots[x] = one.pick.name;
			row.slots[y] = two.pick.name;
		}
	}
}

const sorted = (people: Person[]) => [...people].sort((a, b) => a.rota.localeCompare(b.rota));

/**
 * The plan for every open job from `from` to `to`, soonest Sunday first. Within a Sunday the job
 * with the fewest people who could do it is filled first, so the one person able to do it is not
 * used up elsewhere. Each pick counts towards the Sundays after it.
 */
export function draftPlan(input: DraftInput): DraftSlot[] {
	const board = new Board(input.rows);
	const people = sorted(input.people);
	const out: DraftSlot[] = [];
	const counts: JobCounts = new Map();
	for (const row of board.rows)
		for (const k of allSlots(row.slots)) if (row.slots[k]) countJob(counts, row.slots[k]!, k);
	for (const row of board.rows) {
		if (row.date < input.from || row.date > input.to) continue;
		const open = draftSlots(row).filter((k) => row.slots[k] === '');
		const done: DraftSlot[] = [];
		while (open.length) {
			const options = open.map((slot) => ({
				slot,
				...candidates(board, input, people, row, slot)
			}));
			// Fewest choices first; the rota's seat order breaks a tie.
			options.sort(
				(a, b) =>
					a.fit.filter((c) => !c.learning).length - b.fit.filter((c) => !c.learning).length ||
					a.fit.length - b.fit.length ||
					bySlot(a.slot, b.slot)
			);
			const { slot, fit, left } = options[0];
			const [first, second] = fit;
			done.push({
				serviceId: row.id,
				date: row.date,
				special: row.special,
				note: row.note,
				slot,
				pick: first ? suggestion(first, row, slot) : null,
				next: second ? suggestion(second, row, slot) : null,
				gap: first ? '' : gapWords(jobName(SLOT_INFO[slot].word), left)
			});
			if (first) board.place(row, slot, first.person.rota);
			open.splice(open.indexOf(slot), 1);
		}
		done.sort((a, b) => bySlot(a.slot, b.slot));
		balanceJobs(board, input, row, done, counts);
		for (const d of done) if (d.pick) countJob(counts, d.pick.name, d.slot);
		out.push(...done);
	}
	return out;
}

/**
 * Which of these picks may still be written, checked against the rota as it is now and each
 * other, in order: the slot is open and the person passes every "never" rule.
 */
export function stillValid(
	input: DraftInput,
	picks: { serviceId: string; slot: string; person: string }[]
): boolean[] {
	const board = new Board(input.rows);
	return picks.map(({ serviceId, slot, person }) => {
		const row = board.rows.find((r) => r.id === serviceId);
		const k = isSlotKey(slot) && slotTeam(slot) === 'av' ? slot : undefined;
		const p = input.people.find((x) => x.rota === person);
		if (!row || !k || !p || row.slots[k] !== '') return false;
		if (row.date < input.from || row.date > input.to) return false;
		const j = judge(board, input, row, k, p);
		if (!j?.ok) return false;
		board.place(row, k, person);
		return true;
	});
}
