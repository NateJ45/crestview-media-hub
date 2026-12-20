// Standby and learning words for the Friday emails, the same rules as the Sheet script's
// sendFridayReminders (docs/EMAIL-PLAN.md): Schedule J and K may hold several names; a learner is
// paired with the first job on the row they are Training in whose holder is not also learning it.
// Pure but for `traineesFor`. A partner appears by first name only (it is the reader's own Sunday).
import { jobName } from '#lib/catalog.js';
import type { Service } from '#lib/rota-types.js';
import { serviceSlots, servicesOn } from '#lib/slots.js';
import { JOBS, serviceTime, withAmPm } from '#lib/team.js';
import type { Setup } from '#lib/rota-types.js';
import { listPeople, listTraining } from './db.js';
import { serviceOn, specialWords } from '#lib/service-words.js';

const key = (s: string) => s.trim().toLowerCase();
const NONE = '—';
const FIELD = { Camera: 'camera', Sound: 'sound', ProPresenter: 'pro', Stream: 'stream' } as const;
/** Training row fields that are not a job added in the hub (those are keyed by job key). */
const NOT_ADDED = new Set(['name', 'note', 'camera', 'sound', 'pro', 'stream', 'photo', 'video']);

/** "Sam, Pat" to lower-cased names. A long dash means nobody. */
export const namesIn = (cell: string): string[] =>
	cell
		.split(/[,/&]| and /)
		.map(key)
		.filter((n) => n && n !== NONE);

/** "rota|Role" for every job someone is Training in. */
export async function traineesFor(db: D1Database): Promise<Set<string>> {
	const [people, training] = await Promise.all([listPeople(db), listTraining(db)]);
	const byFull = new Map(training.map((t) => [key(t.name), t]));
	const out = new Set<string>();
	for (const p of people) {
		const t = byFull.get(key(p.full));
		if (!t) continue;
		for (const [role, field] of Object.entries(FIELD))
			if (key(t[field] ?? '') === 'training') out.add(`${key(p.rota)}|${role}`);
		// A job added in the hub: its stored role word is its key.
		for (const [job, level] of Object.entries(t))
			if (!NOT_ADDED.has(job) && key(level ?? '') === 'training') out.add(`${key(p.rota)}|${job}`);
	}
	return out;
}

/** "Traditional, 11:00 am: learning Sound with Pat" for one learner on one row. */
export function learningLine(
	row: Service,
	rota: string,
	trainees: ReadonlySet<string>,
	setup: Setup | null
): string {
	const learning = (name: string, role: string) => trainees.has(`${key(name)}|${role}`);
	const at = (service: string) => {
		const regular = row.special ? null : serviceTime(setup, service, row.date, false);
		const time = row.special ? specialWords(row.note).time : regular && withAmPm(regular);
		const name = row.special ? specialWords(row.note).name : serviceOn(service, row);
		return `${name}${time ? `, ${time}` : ''}`;
	};
	const seats = serviceSlots(row.slots);
	for (const k of seats) {
		const holder = (row.slots[k] ?? '').trim();
		const { role, service } = JOBS[k];
		if (!holder || holder === NONE || key(holder) === key(rota)) continue;
		if (service === 'Both services') continue;
		if (learning(rota, role) && !learning(holder, role))
			return `${at(service)}: learning ${jobName(role)} with ${holder.split(/\s+/)[0]}`;
	}
	// No partner to name the service: say one only when the day has one, never a guess.
	const on = servicesOn(row.slots, row.date);
	return row.special || on.length === 1
		? `${at(on[0] ?? '')}: learning with the team`
		: 'Learning with the team. A leader can say which service to come to';
}

/** The extra lines on the Friday reminder of someone who has a job on the row. */
export function jobHolderLines(
	row: Service,
	rota: string,
	roles: readonly string[],
	trainees: ReadonlySet<string>,
	setup: Setup | null
): string[] {
	const out: string[] = [];
	const still = [...new Set(roles.filter((r) => trainees.has(`${key(rota)}|${r}`)))];
	if (still.length)
		out.push(
			`You are still learning ${still.map(jobName).join(' and ')}. Please arrive a little early, so an experienced person can help you.`
		);
	if (namesIn(row.learning).includes(key(rota)))
		out.push(`You are also down as learning. ${learningLine(row, rota, trainees, setup)}.`);
	if (namesIn(row.standby).includes(key(rota)))
		out.push(
			'You are also down as standby, but you are already serving, so there is nothing extra to do.'
		);
	return out;
}
