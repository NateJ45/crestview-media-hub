// The Sheet's Monday jobs (`mondayHousekeeping_`), worked out from the hub's copy of the rota
// (docs/REFERENCE.md "Housekeeping", AV rota step A6). Pure: it plans and never writes.
// server/av-housekeeping.ts runs it; av-rota.ts does the writing.
import { isFirstService, serviceName } from './catalog.js';
import { pastLeavers } from '#lib/leavers.js';
import { fits } from '#lib/rota-draft.js';
import { SLOT_INFO } from '#lib/admin-info.js';
import { NOT_NEEDED, type Person, type ServiceSlotKey, type SlotKey } from '#lib/rota-types.js';
import { serviceSlots, trainingJobOf } from '#lib/slots.js';
import { planRepeat, type RepeatSpec } from '#lib/repeat-rule.js';
import { planSpecials, timeIn, type YearlySpecial } from '#lib/special-services.js';

export interface HkSunday {
	id: string;
	date: string;
	special: boolean;
	note: string;
	/** Taken off the rota: never added again, and not looked at. */
	archived: boolean;
	/** The six jobs, and any extra seat the date has. */
	slots: Record<ServiceSlotKey, string> & Partial<Record<SlotKey, string>>;
	away: string[];
}

export interface HkPerson {
	rota: string;
	full: string;
	status: string;
	until: string;
	email: string;
	services: string;
	creative: boolean;
}

export interface HkState {
	sundays: HkSunday[];
	people: HkPerson[];
	/** Full names that already have a Training row. */
	trainingNames: string[];
	/** `${full}|${job}` to the mark. */
	marks: Map<string, string>;
	specials: YearlySpecial[];
	/** The repeating specials still running. */
	repeats?: RepeatSpec[];
	serviceNames: [string, string];
}

export interface HkPlan {
	/** Ordinary Sundays to add. */
	sundays: string[];
	specials: { date: string; note: string; service: 0 | 1; repeat?: string }[];
	/** "Time to be confirmed" rows to give a time. */
	times: { id: string; date: string; note: string }[];
	/** Rota names whose last Sunday has passed. */
	leavers: string[];
	/** Who needs a Training row. */
	training: { rota: string; full: string }[];
	tableProblems: string[];
	/** The problems report: things that quietly break the rota. Nothing is changed for these. */
	names: { date: string; name: string }[];
	emails: string[];
	wrongJob: { date: string; rota: string; job: string; why: string }[];
	noTime: { date: string; title: string }[];
	openJobs: number;
}

const DAY = 864e5;
const at = (iso: string) => Date.parse(`${iso}T12:00:00Z`);
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const addDays = (date: string, n: number) => iso(at(date) + n * DAY);
const isSunday = (date: string) => new Date(at(date)).getUTCDay() === 0;

/** The Schedule runs to 31 December of next year. */
export const endOfNextYear = (today: string) => `${Number(today.slice(0, 4)) + 1}-12-31`;

/** Sundays after the last ordinary Sunday row, to the end of next year. None when there is no row. */
export function sundaysToAdd(rows: readonly HkSunday[], today: string): string[] {
	const last = rows.filter((r) => !r.special).reduce((max, r) => (r.date > max ? r.date : max), '');
	if (!last) return [];
	const taken = new Set(rows.map((r) => r.id));
	const out: string[] = [];
	let date = addDays(last, 1);
	while (!isSunday(date)) date = addDays(date, 1);
	for (const end = endOfNextYear(today); date <= end; date = addDays(date, 7))
		if (!taken.has(date)) out.push(date);
	return out;
}

const EMAIL = /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/;
export function planHousekeeping(state: HkState, today: string): HkPlan {
	const live = state.sundays.filter((r) => !r.archived);
	const sundays = sundaysToAdd(state.sundays, today);

	// Specials are planned against the rows as they will be once the Sundays are in.
	const rows = [
		...live.map((r) => ({ id: r.id, date: r.date, note: r.note })),
		...sundays.map((date) => ({ id: date, date, note: '' }))
	];
	const plan = planSpecials(state.specials, rows, today, endOfNextYear(today));
	const tableProblems = [...plan.problems];
	const removed = new Set(
		state.sundays.filter((r) => r.archived).map((r) => `${r.date}|${r.note.toLowerCase()}`)
	);
	const sundayDates = new Set(rows.map((r) => r.date));
	const specials = plan.add
		.filter((a) => !removed.has(`${a.date}|${a.note.toLowerCase()}`))
		.filter((a) => {
			if (!isSunday(a.date) || sundayDates.has(a.date)) return true;
			tableProblems.push(`${a.note}: ${a.date} has no Sunday row yet.`);
			return false;
		})
		.sort((a, b) => a.date.localeCompare(b.date));
	// Repeating specials: nothing already on the Schedule (or taken off it) is made twice.
	const taken = new Set(
		[...state.sundays, ...specials].map((r) => `${r.date}|${r.note.toLowerCase()}`)
	);
	const repeated: HkPlan['specials'] = [];
	for (const r of state.repeats ?? [])
		for (const d of planRepeat(r, taken, today, endOfNextYear(today))) {
			taken.add(`${d.date}|${d.note.toLowerCase()}`);
			repeated.push({ ...d, service: 0, repeat: r.id });
		}
	const times = plan.fill.map((f) => ({
		id: rows[f.index].id,
		date: rows[f.index].date,
		note: f.note
	}));

	const gone = new Set(pastLeavers(state.people as unknown as Person[], today).map((p) => p.rota));
	const have = new Set(state.trainingNames.map((n) => n.trim()));
	const training = state.people
		.filter((p) => !gone.has(p.rota) && (p.status === 'On rota' || p.creative))
		.filter((p) => p.full.trim() && !have.has(p.full.trim()))
		.map((p) => ({ rota: p.rota, full: p.full.trim() }));

	// The problems report: today's rows onwards (past rows keep old names as history).
	const people = new Map(state.people.map((p) => [p.rota, p]));
	const names = new Map<string, { date: string; name: string }>();
	const wrongJob: HkPlan['wrongJob'] = [];
	const noTime: HkPlan['noTime'] = [];
	let openJobs = 0;
	for (const row of live.filter((r) => r.date >= today)) {
		const unknown = (name: string) => names.set(`${row.date}|${name}`, { date: row.date, name });
		for (const key of serviceSlots(row.slots)) {
			const name = row.slots[key] ?? '';
			if (name === NOT_NEEDED) continue;
			if (!name) {
				if (row.date < addDays(today, 28)) openJobs++;
				continue;
			}
			const p = people.get(name);
			if (!p) {
				unknown(name);
				continue;
			}
			const info = SLOT_INFO[key];
			// A whole-day seat is at both services: their services choice is not judged on it.
			const wholeDay = info.service === 'Both services';
			const second = info.service === 'Contemporary';
			// The first two go by their Setup names; an added service by its id.
			const service = isFirstService(info.service)
				? state.serviceNames[second ? 1 : 0] || info.service
				: info.service;
			const fit = wholeDay ? 'yes' : fits(p.services, service);
			const mark = (state.marks.get(`${p.full.trim()}|${trainingJobOf(key)}`) ?? '').trim();
			const why =
				fit === 'backup'
					? `${serviceName(service)} is only an emergency backup for them`
					: fit === 'no'
						? `they do not serve at ${serviceName(service)}`
						: /^train/i.test(mark)
							? ''
							: `they are not trained for ${info.job}`;
			if (why) wrongJob.push({ date: row.date, rota: name, job: info.job, why });
		}
		for (const name of row.away) if (!people.has(name)) unknown(name);
		if (row.special && row.date <= addDays(today, 56) && !timeIn(row.note))
			noTime.push({ date: row.date, title: row.note.split(',')[0].trim() || 'Special service' });
	}
	const emails = state.people
		.filter((p) => p.status === 'On rota' && p.email.trim())
		.filter((p) => !p.email.split(/[,;]+/).every((e) => EMAIL.test(e.trim())))
		.map((p) => p.rota);

	return {
		sundays,
		specials: [...specials, ...repeated].sort((a, b) => a.date.localeCompare(b.date)),
		times,
		leavers: [...gone],
		training,
		tableProblems,
		names: [...names.values()],
		emails,
		wrongJob,
		noTime,
		openJobs
	};
}

export interface HkCounts {
	sundays: number;
	specials: number;
	times: number;
	leavers: number;
	training: number;
	tableProblems: number;
	names: number;
	emails: number;
	wrongJob: number;
	noTime: number;
	openJobs: number;
}

export function countsOf(plan: HkPlan): HkCounts {
	return {
		sundays: plan.sundays.length,
		specials: plan.specials.length,
		times: plan.times.length,
		leavers: plan.leavers.length,
		training: plan.training.length,
		tableProblems: plan.tableProblems.length,
		names: plan.names.length,
		emails: plan.emails.length,
		wrongJob: plan.wrongJob.length,
		noTime: plan.noTime.length,
		openJobs: plan.openJobs
	};
}

const n = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;

/** "add 2 Sundays, 1 special service" for the changes; '' when there is nothing to change. */
export function changeWords(c: HkCounts): string {
	return [
		c.sundays && n(c.sundays, 'Sunday'),
		c.specials && n(c.specials, 'special service'),
		c.times && n(c.times, 'special service time'),
		c.leavers && n(c.leavers, 'leaver off the rota', 'leavers off the rota'),
		c.training && n(c.training, 'Training row')
	]
		.filter(Boolean)
		.join(', ');
}

/** The report's counts, worded; '' when there is nothing to look at. */
export function problemWords(c: HkCounts): string {
	return [
		c.names && n(c.names, 'name not on the Roster', 'names not on the Roster'),
		c.wrongJob && n(c.wrongJob, 'job to check', 'jobs to check'),
		c.emails && n(c.emails, 'email address to check', 'email addresses to check'),
		c.noTime && n(c.noTime, 'special service with no time', 'special services with no time'),
		c.tableProblems &&
			n(c.tableProblems, 'line to fix in the specials list', 'lines to fix in the specials list'),
		c.openJobs && n(c.openJobs, 'open job in 4 weeks', 'open jobs in 4 weeks')
	]
		.filter(Boolean)
		.join(', ');
}
