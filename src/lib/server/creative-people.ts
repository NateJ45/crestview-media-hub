// The Creative desk's People (docs/CREATIVE-SPLIT-PLAN.md step 2, docs/REFERENCE.md "Creative
// leaders' desk"): the Creative rota (Roster S), each person's Photo and Video marks (Training G:H),
// their next sign-off and their contact email, for a lead of Creative and admins only. Writes go
// to the Sheet through the existing contract actions, each with `expected`: Roster S membership
// (`setRosterField creativeRota`), services and the monthly limit for people on the Creative rota
// and NOT on the AV rota (shared Roster K:L cells stay the AV desk's for AV people), Photo and
// Video marks up only (`setTraining`), and path sign-offs (`signOff`). Never a phone, the Roster
// notes, Setup or any AV cell; the Sheet hears a Setup C10 name (sheet-by.ts), the audit row keeps
// the person.
import { CREATIVE_ROTA_YES, ROSTER_FIELD_WORDS } from '#lib/roster-edit.js';
import { TRAINING_INFO, isSheetTrainingJob, type TrainingJob } from '#lib/admin-info.js';
import { pathProgress, signedOff } from '#lib/training-paths.js';
import { CREATIVE_TRAINING_JOBS, creativeTeam } from '#lib/rota-teams.js';
import { creativeRoleRows } from './creative-team.js';
import { trainingRow } from '#lib/training-row.js';
import type { Person } from '#lib/rota-types.js';
import { allSlots } from '#lib/slots.js';
import { slotTeam } from '#lib/rota-teams.js';
import { addDays, getMeta, listPeople, listTraining, servicesInRange } from './db.js';
import { livePaths, progressFor } from './training-paths.js';
import { send, type RosterDeps, type RosterOutcome } from './roster-setup.js';

/** Up only: a mark may move Not trained, Training, Trained, never down (as `matrixAfterSignOff`). */
const RANK: Record<string, number> = { '': 0, 'not trained': 0, training: 1, trained: 2 };
export const rankOf = (v: string) => RANK[v.trim().toLowerCase()] ?? 0;

export interface CreativeMark {
	job: TrainingJob;
	label: string;
	level: string;
	/** The next step on the job's path is a leader's sign-off: its id and title. */
	signOff: { stepId: string; title: string } | null;
	done: number;
	total: number;
}

export interface CreativePerson {
	rota: string;
	/** Roster H, shown to Creative leads for their own team only. */
	email: string;
	services: string;
	maxPerMonth: string;
	/** Also on the AV rota: services and the monthly limit are the AV desk's cells then. */
	onAv: boolean;
	/** On Roster S, the Creative rota itself (the others are on the team through Roles or a mark). */
	onRota: boolean;
	/** Why they are on the Creative team ("Creative rota", "Roles", "Photo mark"): creativeTeam. */
	why: string[];
	marks: CreativeMark[];
	/** Photo and Video Sundays in the last year and in the next eight weeks. */
	served: number;
	ahead: number;
	lastServed: string | null;
}

export interface CreativePeople {
	people: CreativePerson[];
	/** Roster people not on the Creative team (rota names only), for "Add to the Creative rota". */
	others: string[];
	/** Roles members with no Roster row: on the team, shown so the leader can add them to the Roster. */
	offRoster: { name: string }[];
	/** Photo and Video marks the Sheet's Training tab has columns for (contract 1.7). */
	sheetJobs: TrainingJob[];
	choices: { services: string[]; maxPerMonth: string[]; training: string[] };
}

export async function creativePeople(db: D1Database, today: string): Promise<CreativePeople> {
	const [people, training, meta, paths, marks, rows, roles] = await Promise.all([
		listPeople(db),
		listTraining(db),
		getMeta(db),
		livePaths(db),
		progressFor(db),
		servicesInRange(db, addDays(today, -364), addDays(today, 8 * 7 - 1)),
		creativeRoleRows(db)
	]);
	// The one Creative team list (rota-teams.ts creativeTeam), as the picker and health read it.
	const team = creativeTeam(people, training, roles, today);
	const members = new Set(team.rota);
	const served = new Map<string, string[]>();
	for (const s of rows)
		for (const k of allSlots(s.slots).filter((x) => slotTeam(x) === 'creative')) {
			const v = s.slots[k];
			if (v) served.set(v, [...(served.get(v) ?? []), s.date]);
		}
	const creativePaths = paths.filter((p) =>
		(CREATIVE_TRAINING_JOBS as readonly string[]).includes(p.job)
	);
	const toPerson = (p: Person): CreativePerson => {
		const row = trainingRow(training, p);
		const days = served.get(p.rota) ?? [];
		const past = days.filter((d) => d < today);
		return {
			rota: p.rota,
			email: p.email,
			services: p.services,
			maxPerMonth: p.maxPerMonth,
			onAv: p.status === 'On rota',
			onRota: !!p.creativeRota,
			why: team.why[p.rota] ?? [],
			marks: creativePaths.map((path) => {
				const mine = marks.filter((m) => m.person === p.rota && m.job === path.job);
				const prog = pathProgress(path.steps, mine);
				const level = String(row?.[path.job] ?? '');
				return {
					job: path.job,
					label: TRAINING_INFO[path.job].job,
					level,
					// The next step is a leader's and the mark is not Trained yet (as on the AV profile).
					signOff:
						prog.next && signedOff(prog.next.kind) && rankOf(level) < 2
							? { stepId: prog.next.id, title: prog.next.title }
							: null,
					done: prog.done,
					total: prog.total
				};
			}),
			served: past.length,
			ahead: days.length - past.length,
			lastServed: past.toSorted().at(-1) ?? null
		};
	};
	return {
		people: people.filter((p) => members.has(p.rota)).map(toPerson),
		others: people.filter((p) => !members.has(p.rota)).map((p) => p.rota),
		offRoster: team.offRoster,
		sheetJobs: CREATIVE_TRAINING_JOBS.filter((j) => isSheetTrainingJob(j, meta?.trainingJobs)),
		choices: {
			services: meta?.choices?.services ?? ['Both'],
			maxPerMonth: meta?.choices?.maxPerMonth ?? ['1', '2', '3', '4', '5'],
			training: ['Training', 'Trained']
		}
	};
}

const text = (f: FormData, k: string) => String(f.get(k) ?? '').trim();
const bad = (status: number, message: string, field?: string): RosterOutcome => ({
	ok: false,
	status,
	message,
	field
});

/**
 * "Add to the Creative rota" / "Take off the Creative rota": Roster S only, with `expected`.
 * `sheetBy` is the Setup C10 name the Sheet hears; `by` (the person) is audited.
 */
export async function setCreativeRota(
	deps: RosterDeps,
	by: string,
	sheetBy: string,
	form: FormData
): Promise<RosterOutcome> {
	const name = text(form, 'name');
	const on = text(form, 'on') === 'yes';
	const people = await listPeople(deps.db);
	const p = people.find((x) => x.rota === name);
	if (!p) return bad(404, 'That person is not in People any more.');
	const expected = p.creativeRota ? CREATIVE_ROTA_YES : '';
	const value = on ? CREATIVE_ROTA_YES : '';
	if (value === expected)
		return { ok: true, message: `${name} is ${on ? 'already' : 'not'} on the Creative schedule.` };
	const r = await send(
		deps,
		by,
		{ action: 'setRosterField', by: sheetBy, name, field: 'creativeRota', value, expected },
		{ name, field: 'creativeRota', value },
		ROSTER_FIELD_WORDS.creativeRota,
		'creativeRota'
	);
	if (!r.ok) return r;
	await deps.refresh?.().catch(() => {});
	return {
		ok: true,
		message: on
			? `${name} is on the Creative schedule now.`
			: `${name} is off the Creative schedule now.`
	};
}

/**
 * Services and the monthly limit of someone on the Creative rota and NOT on the AV rota: those
 * Roster cells are shared, so for an AV person they stay the AV desk's (refused here).
 */
export async function setCreativeWishes(
	deps: RosterDeps,
	by: string,
	sheetBy: string,
	form: FormData
): Promise<RosterOutcome> {
	const name = text(form, 'name');
	const people = await listPeople(deps.db);
	const p = people.find((x) => x.rota === name);
	if (!p || !p.creativeRota) return bad(404, 'That person is not on the Creative schedule.');
	if (p.status === 'On rota')
		return bad(
			403,
			`${name} is on the AV schedule too, so their services and monthly limit are changed on the AV desk.`
		);
	const sent: string[] = [];
	for (const field of ['services', 'maxPerMonth'] as const) {
		if (!form.has(field)) continue;
		const value = text(form, field);
		const expected = text(form, `expected_${field}`);
		if (value === expected) continue;
		if (value.length > 60) return bad(400, 'That is too long for one cell.', field);
		const r = await send(
			deps,
			by,
			{ action: 'setRosterField', by: sheetBy, name, field, value, expected },
			{ name, field, value },
			ROSTER_FIELD_WORDS[field],
			field
		);
		if (!r.ok) return r;
		sent.push(ROSTER_FIELD_WORDS[field]);
	}
	if (!sent.length) return { ok: true, message: `Nothing changed for ${name}.` };
	await deps.refresh?.().catch(() => {});
	return { ok: true, message: `Saved for ${name}: ${sent.join(', ').toLowerCase()}.` };
}
