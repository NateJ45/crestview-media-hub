// The full rota for the signed-in team (Many weeks, `/my/schedule`): every service from the church's today on,
// with the whole team, read only. It is cut down here, the one place: rota names, jobs,
// standby, learning and the service note, and nothing else. Never away dates (the Schedule's
// Away column), contacts, training, under-18 detail or anything a coordinator sees.
import { serviceName } from './catalog.js';
import { SLOT_INFO } from '#lib/admin-info.js';
import { NOT_NEEDED, type CreativeSlotKey, type Service, type SlotKey } from '#lib/rota-types.js';
import { catalog } from '#lib/catalog.js';
import { isChanged } from '#lib/date-changes.js';
import { bySlotOn, serviceSlots } from '#lib/slots.js';

export interface RotaJob {
	key: SlotKey;
	job: string;
	service: string;
	tone: string;
	/** The rota name, '' = still needed, '—' = not needed (Photo and Video: '' = nobody). */
	name: string;
	mine: boolean;
	/** Whether the named person said yes to this place (true), or has not answered (false). Only set when the caller passes `said`. */
	yes?: boolean;
}

export interface RotaDay {
	id: string;
	date: string;
	special: boolean;
	note: string;
	jobs: RotaJob[];
	standby: string;
	learning: string;
	/** Service jobs still needed (Photo and Video never count). */
	open: number;
	mine: boolean;
	/** The date has a time, place or number of its own ("Changed"). */
	changed: boolean;
}

export interface RotaMonth {
	key: string;
	days: RotaDay[];
}

/** One thing a person does on a day: a job (tone = the job's colour key), standby or learning. */
export interface RotaPart {
	tone: string;
	job: string;
	/** 'Traditional', 'Contemporary', or '' for a whole-day job, standby or learning. */
	service: string;
}

export interface RotaPerson {
	name: string;
	mine: boolean;
	days: {
		id: string;
		date: string;
		special: boolean;
		note: string;
		/** The same in words ("Traditional Sound", "Standby"). */
		jobs: string[];
		parts: RotaPart[];
	}[];
}

export interface FullRota {
	months: RotaMonth[];
	people: RotaPerson[];
}

/** Cut one service down to what any team member may see. */
/** Whether this person has said yes on this service row (`isConfirmed` over the stored yeses). */
export type SaidYes = (s: Service, name: string) => boolean;

export function rotaDay(
	s: Service,
	me: string,
	creative: readonly CreativeSlotKey[],
	said?: SaidYes
): RotaDay {
	const keys: SlotKey[] = [...serviceSlots(s.slots), ...creative].sort(bySlotOn(s.date));
	const jobs = keys
		.filter((k) => s.slots[k] !== undefined)
		.map((k): RotaJob => {
			const name = String(s.slots[k] ?? '').trim();
			return {
				key: k,
				job: SLOT_INFO[k].job,
				service: SLOT_INFO[k].service,
				tone: SLOT_INFO[k].tone,
				name,
				mine: !!me && name === me,
				...(said && name && name !== NOT_NEEDED ? { yes: said(s, name) } : {})
			};
		});
	const standby = (s.standby ?? '').trim();
	const learning = (s.learning ?? '').trim();
	return {
		id: s.id,
		date: s.date,
		special: !!s.special,
		note: (s.note ?? '').trim(),
		jobs,
		standby: standby === NOT_NEEDED ? '' : standby,
		learning: learning === NOT_NEEDED ? '' : learning,
		open: serviceSlots(s.slots).filter((k) => (s.slots[k] ?? '') === '').length,
		mine: !!me && (jobs.some((j) => j.mine) || standby === me || learning === me),
		changed: isChanged(catalog(), s)
	};
}

const isName = (n: string) => n !== '' && n !== NOT_NEEDED;

/** Every service by month, and every person's services (named people only, by first service). */
export function fullRota(
	services: readonly Service[],
	me: string,
	creative: readonly CreativeSlotKey[] = [],
	said?: SaidYes
): FullRota {
	const days = services.map((s) => rotaDay(s, me, creative, said));
	const months: RotaMonth[] = [];
	for (const d of days) {
		const key = d.date.slice(0, 7);
		const last = months.at(-1);
		if (last?.key === key) last.days.push(d);
		else months.push({ key, days: [d] });
	}
	const people = new Map<string, RotaPerson>();
	const add = (name: string, d: RotaDay, what: string, part: RotaPart) => {
		if (!isName(name)) return;
		let p = people.get(name);
		if (!p) {
			p = { name, mine: name === me, days: [] };
			people.set(name, p);
		}
		let day = p.days.find((x) => x.id === d.id);
		if (!day) {
			day = { id: d.id, date: d.date, special: d.special, note: d.note, jobs: [], parts: [] };
			p.days.push(day);
		}
		day.jobs.push(what);
		day.parts.push(part);
	};
	for (const d of days) {
		for (const j of d.jobs) {
			// A special service is one service, named by its own note: its jobs stand alone.
			const where = j.service === 'Both services' || d.special ? '' : `${serviceName(j.service)} `;
			const service = j.service === 'Both services' ? '' : j.service;
			add(j.name, d, `${where}${j.job}`, { tone: j.tone, job: j.job, service });
		}
		add(d.standby, d, 'Standby', { tone: 'standby', job: 'Standby', service: '' });
		add(d.learning, d, 'Learning', { tone: 'learning', job: 'Learning', service: '' });
	}
	// The viewer first, then by name.
	const list = [...people.values()].sort((a, b) =>
		a.mine !== b.mine ? (a.mine ? -1 : 1) : a.name.localeCompare(b.name)
	);
	return { months, people: list };
}

/**
 * The same rota with first names only, for a worship or Creative guest who is not on the AV rota
 * (docs/SERVICE-PAGE-PLAN.md "Many weeks"). A last initial is added only where two people share a
 * first name ("Sam K."). The full name never leaves the server for such a viewer; `mine` is kept
 * as it was cut.
 */
export function firstNamesOnly(rota: FullRota): FullRota {
	const first = (n: string) => n.split(/\s+/)[0] ?? '';
	const all = new Set<string>();
	for (const m of rota.months)
		for (const d of m.days) {
			for (const j of d.jobs) if (isName(j.name)) all.add(j.name);
			if (d.standby) all.add(d.standby);
			if (d.learning) all.add(d.learning);
		}
	for (const p of rota.people) all.add(p.name);
	const byFirst = new Map<string, number>();
	for (const n of all) byFirst.set(first(n), (byFirst.get(first(n)) ?? 0) + 1);
	const short = (name: string): string => {
		const n = name.trim();
		if (!isName(n)) return name;
		const last = n.split(/\s+/).slice(1).at(-1);
		return (byFirst.get(first(n)) ?? 0) > 1 && last
			? `${first(n)} ${last[0].toUpperCase()}.`
			: first(n);
	};
	return {
		months: rota.months.map((m) => ({
			...m,
			days: m.days.map((d) => ({
				...d,
				jobs: d.jobs.map((j) => ({ ...j, name: short(j.name) })),
				standby: short(d.standby),
				learning: short(d.learning)
			}))
		})),
		people: rota.people.map((p) => ({ ...p, name: short(p.name) }))
	};
}
