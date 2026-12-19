// In-app forms (check-in, training update, problem report): dormant until FORMS_IN_APP is "on".
// Each one goes through `callAction`, which the hub answers itself (av-rota.ts). `by` is always
// the signed-in rota name, never a form field. Pure builders validate first, so obvious junk is
// never stored; the submit functions never throw.
import { byServiceTime } from '#lib/service-sort.js';
import { addedServices, serviceName, jobName } from '#lib/catalog.js';
import type { Action, ActionResult, Person, Service, Setup, Training } from '#lib/rota-types.js';
import { longDate } from '#lib/team.js';
import { addDays, audit } from './db.js';
import { problemLine } from './chat-lines.js';
import { callAction, type SheetEnv } from './sheet.js';
import { alertsOn, formAlert, sendLeaderAlert, type AlertEnv } from './leader-alerts.js';

/** The feature flag: on only when the Worker value is exactly "on". */
export function formsInApp(env: { FORMS_IN_APP?: string }): boolean {
	return env.FORMS_IN_APP === 'on';
}

/**
 * Last day the check-in offers as an away date. Same as CI_FORM_LAST_DAY_ in the church's
 * `AV Rota/modules/checkin.gs`; change both together.
 */
export const CHECK_IN_LAST_DAY = '2027-03-31';

/** How far back and forward the problem form's day list goes (the Sheet's own window). */
export const PROBLEM_DAYS_BACK = 35;
export const PROBLEM_DAYS_AHEAD = 6;

export const NOTE_MAX = 1000;
export const WHAT_MAX = 2000;
export const PHONE_MAX = 40;

/** The Sheet's CI_OFTEN_ list: value sent, words shown. */
export const OFTEN: { value: number; label: string }[] = [
	{ value: 1, label: '1 Sunday a month' },
	{ value: 2, label: '2 Sundays a month' },
	{ value: 3, label: '3 Sundays a month' },
	{ value: 5, label: 'Every Sunday is OK' }
];

export const TRAINING_JOBS = [
	{
		key: 'camera',
		get label() {
			return jobName('camera');
		}
	},
	{
		key: 'sound',
		get label() {
			return jobName('sound');
		}
	},
	{
		key: 'pro',
		get label() {
			return jobName('pro');
		}
	},
	{ key: 'stream', label: 'Livestream' }
] as const;
export type TrainingJob = (typeof TRAINING_JOBS)[number]['key'];

/** Training values with the plain words the page shows. */
export const TRAINING_LEVELS = [
	{ value: 'Trained', label: 'I can do it on my own' },
	{ value: 'Training', label: "I'm learning or would like to" },
	{ value: 'Not trained', label: 'Not for me' }
] as const;

export const STREAM_ANSWERS = ['Yes', 'No', 'Not sure'] as const;
export const OTHER_DAY = 'other';

/** What a form submit tells the page. */
export type FormResult =
	| { state: 'ok' }
	| { state: 'off' }
	| { state: 'locked' }
	| { state: 'invalid'; message: string }
	| { state: 'error'; message: string };

/** Plain words for the Sheet's answer to one of the three actions. */
export function formResult(r: ActionResult): FormResult {
	if (r.ok) return { state: 'ok' };
	if (r.reason === 'forbidden' && r.message === 'off') return { state: 'off' };
	if (r.reason === 'locked') return { state: 'locked' };
	if (r.reason === 'invalid') {
		return {
			state: 'invalid',
			message: `The rota did not accept that${r.message ? `: ${r.message}` : '.'}`
		};
	}
	if (r.reason === 'unreachable') {
		return {
			state: 'error',
			message: "We couldn't reach the rota. Please try again in a minute."
		};
	}
	if (r.reason === 'forbidden') {
		return {
			state: 'error',
			message: r.message?.includes('fixture')
				? 'The rota is not connected here, so nothing was sent.'
				: 'The rota did not allow that.'
		};
	}
	return { state: 'error', message: 'Something went wrong. Nothing was sent.' };
}

/** Words for a message the page shows for a result (null when ok or off, which have their own copy). */
export function resultMessage(r: FormResult): string {
	switch (r.state) {
		case 'locked':
			return 'The rota is busy, please try again in a minute.';
		case 'invalid':
		case 'error':
			return r.message;
		case 'off':
			return "This isn't switched on yet. Please tell a leader.";
		default:
			return '';
	}
}

// ---------- shared helpers ----------

type Built<T> = { ok: true; action: T } | { ok: false; message: string };

const FORMULA_FREE = (s: string) => s.trim();

function textField(
	v: unknown,
	label: string,
	max: number
): { ok: true; value: string } | { ok: false; message: string } {
	const s = typeof v === 'string' ? FORMULA_FREE(v) : '';
	if (s.length > max) return { ok: false, message: `${label} is too long (up to ${max} letters).` };
	return { ok: true, value: s };
}

/** How the weekday of a yyyy-MM-dd date reads: 0 = Sunday. */
function weekday(iso: string): number {
	return new Date(`${iso}T00:00:00Z`).getUTCDay();
}

// ---------- check-in ----------

export interface AwayDate {
	date: string;
	label: string;
}

/**
 * The days the check-in offers as away dates: every Sunday from `today` to the last day, plus
 * any special service on another weekday in that range (one choice per day), in date order.
 * Mirrors ci_dates_ in the Sheet.
 */
export function checkInDates(
	rows: Pick<Service, 'date' | 'special' | 'note'>[],
	today: string,
	last = CHECK_IN_LAST_DAY
): AwayDate[] {
	const out = new Map<string, string>();
	let d = addDays(today, (7 - weekday(today)) % 7);
	for (; d <= last; d = addDays(d, 7)) out.set(d, longDate(d));
	for (const s of rows) {
		if (!s.special || weekday(s.date) === 0 || s.date < today || s.date > last) continue;
		if (out.has(s.date)) continue;
		out.set(s.date, s.note ? `${longDate(s.date)} (${s.note})` : longDate(s.date));
	}
	return [...out.entries()]
		.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
		.map(([date, label]) => ({ date, label }));
}

export interface CheckInInput {
	services: string;
	often: string;
	contact: string;
	away: string[];
	later: string;
	phone: string;
	note: string;
}

export interface CheckInContext {
	servicesChoices: string[];
	contactChoices: string[];
	dates: AwayDate[];
}

export function checkInPayload(
	by: string,
	f: CheckInInput,
	ctx: CheckInContext
): Built<Extract<Action, { action: 'checkIn' }>> {
	if (!f.services || !ctx.servicesChoices.includes(f.services))
		return { ok: false, message: 'Pick a service from the list.' };
	const often = OFTEN.find((o) => String(o.value) === f.often);
	if (!often) return { ok: false, message: 'Pick how often you can help.' };
	if (!f.contact || !ctx.contactChoices.includes(f.contact))
		return { ok: false, message: 'Pick the best way to reach you.' };
	const allowed = new Set(ctx.dates.map((x) => x.date));
	const away = [...new Set(f.away)];
	if (away.some((a) => !allowed.has(a)))
		return { ok: false, message: 'One of the away dates is not on the list. Please pick again.' };
	const later = textField(f.later, 'The later time away', NOTE_MAX);
	if (!later.ok) return later;
	const note = textField(f.note, 'The note', NOTE_MAX);
	if (!note.ok) return note;
	const phone = typeof f.phone === 'string' ? f.phone.trim() : '';
	if (phone && (phone.length > PHONE_MAX || !/^[0-9 ()+\-.]+$/.test(phone)))
		return { ok: false, message: 'The phone number can only have digits, spaces and ( ) + - .' };
	return {
		ok: true,
		action: {
			action: 'checkIn',
			by,
			services: f.services,
			often: often.value,
			contact: f.contact,
			...(away.length ? { away } : {}),
			...(later.value ? { later: later.value } : {}),
			...(phone ? { phone } : {}),
			...(note.value ? { note: note.value } : {})
		}
	};
}

/** The form's starting values from what the Roster says now. */
export function checkInDefaults(p: Person | undefined, ctx: CheckInContext) {
	return {
		services: p && ctx.servicesChoices.includes(p.services) ? p.services : '',
		often: p && OFTEN.some((o) => String(o.value) === p.maxPerMonth) ? p.maxPerMonth : '',
		contact: p && ctx.contactChoices.includes(p.best) ? p.best : ''
	};
}

// ---------- training ----------

export interface TrainingInput {
	jobs: Record<TrainingJob, string>;
	note: string;
}

export function trainingPayload(
	by: string,
	f: TrainingInput
): Built<Extract<Action, { action: 'trainingUpdate' }>> {
	const levels: string[] = TRAINING_LEVELS.map((l) => l.value);
	for (const j of TRAINING_JOBS) {
		if (!levels.includes(f.jobs[j.key])) return { ok: false, message: `Pick one for ${j.label}.` };
	}
	const note = textField(f.note, 'The note', NOTE_MAX);
	if (!note.ok) return note;
	return {
		ok: true,
		action: {
			action: 'trainingUpdate',
			by,
			jobs: {
				camera: f.jobs.camera,
				sound: f.jobs.sound,
				pro: f.jobs.pro,
				stream: f.jobs.stream
			},
			...(note.value ? { note: note.value } : {})
		}
	};
}

/** Current training values for a person (their Training row, matched by full name), or blanks. */
export function trainingDefaults(p: Person | undefined, rows: Training[]): TrainingInput {
	const t = p ? rows.find((r) => r.name === p.full) : undefined;
	const pick = (v: string | undefined) =>
		TRAINING_LEVELS.some((l) => l.value === v) ? (v as string) : '';
	return {
		jobs: {
			camera: pick(t?.camera),
			sound: pick(t?.sound),
			pro: pick(t?.pro),
			stream: pick(t?.stream)
		},
		note: ''
	};
}

// ---------- problem ----------

export interface ProblemDay {
	id: string;
	label: string;
}

/** Service rows from 5 weeks ago up to 6 days ahead, as the problem form offers them. */
export function problemDays(
	rows: Pick<Service, 'id' | 'date' | 'special' | 'note'>[],
	today: string
): ProblemDay[] {
	const from = addDays(today, -PROBLEM_DAYS_BACK);
	const to = addDays(today, PROBLEM_DAYS_AHEAD);
	return rows
		.filter((r) => r.date >= from && r.date <= to)
		.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
		.map((r) => ({
			id: r.id,
			label: r.special && r.note ? `${longDate(r.date)} (${r.note})` : longDate(r.date)
		}));
}

/** The service choices: each service by its name, earliest first, then the fixed ones. */
export function problemServices(
	setup: Setup | null | undefined,
	/** Special services today, offered by their own names. */
	specials: string[] = []
): string[] {
	const first = (id: 'Traditional' | 'Contemporary', at: number) => {
		const s = setup?.services[at];
		return { id: s?.key ?? id, words: `${s?.name ?? serviceName(id)} service` };
	};
	const byTime = byServiceTime(undefined, setup);
	const services = [
		first('Traditional', 0),
		first('Contemporary', 1),
		...addedServices().map((id) => ({ id, words: `${serviceName(id)} service` }))
	].sort((a, b) => byTime(a.id, b.id));
	return [
		...services.map((s) => s.words),
		'Both services',
		...specials,
		'A special service',
		'Not sure'
	];
}

export interface ProblemInput {
	day: string;
	service: string;
	what: string;
	stream: string;
	anonymous: boolean;
}

export function problemPayload(
	by: string,
	f: ProblemInput,
	ctx: { days: ProblemDay[]; services: string[] }
): Built<Extract<Action, { action: 'reportProblem' }>> {
	const other = f.day === OTHER_DAY;
	if (!other && !ctx.days.some((d) => d.id === f.day))
		return { ok: false, message: 'Pick the day from the list.' };
	if (!ctx.services.includes(f.service))
		return { ok: false, message: 'Pick which service it was.' };
	const what = typeof f.what === 'string' ? f.what.trim() : '';
	if (!what) return { ok: false, message: 'Please tell us what happened.' };
	if (what.length > WHAT_MAX)
		return { ok: false, message: `That is too long (up to ${WHAT_MAX} letters).` };
	if (!(STREAM_ANSWERS as readonly string[]).includes(f.stream))
		return { ok: false, message: 'Say whether the livestream was affected.' };
	return {
		ok: true,
		action: {
			action: 'reportProblem',
			by,
			service: f.service,
			what,
			stream: f.stream,
			...(other ? { other: true as const } : { id: f.day }),
			...(f.anonymous ? { anonymous: true as const } : {})
		}
	};
}

// ---------- submit ----------

export interface FormDeps {
	db: D1Database;
	sheet: SheetEnv;
	fetcher?: typeof fetch;
	/** Ask for a pull, so a save the hub kept itself reaches the screens at once. */
	refresh?: () => Promise<unknown>;
}

/** Send a built action, record it in the audit log (no free text), and turn the answer into words. */
export async function sendForm(
	d: FormDeps,
	rota: string,
	built: Built<Action>
): Promise<FormResult> {
	if (!built.ok) return { state: 'invalid', message: built.message };
	const alert = d.sheet as AlertEnv;
	const r = await callAction(d.sheet, built.action);
	if (r.ok && alertsOn(alert))
		await sendLeaderAlert(d.db, alert, await formAlert(d.db, rota, built.action), {
			fetch: d.fetcher
		});
	// A hub-kept save asks for a pull, so the mirror shows it.
	if (r.ok) await d.refresh?.();
	await audit(d.db, rota, built.action.action, { ok: r.ok, reason: r.ok ? null : r.reason });
	// Build E: a sent problem report is one calm line in #help-desk (the service only).
	if (r.ok && built.action.action === 'reportProblem')
		await problemLine(d.db, built.action.service);
	return formResult(r);
}
