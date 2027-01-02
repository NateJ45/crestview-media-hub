// Write side of the Roster and Setup pages (contract 1.8). Every change goes to the Sheet as a
// signed action (docs/sheet-contract.md "Roster and Setup actions"); D1 is only refreshed from
// the Sheet afterwards, never written here. Phones, the Roster notes, the coordinators and the
// extra recipients are never sent: the Sheet script refuses them too.
import { setKindDefaults } from './band-rota.js';
import { catalog, type ServiceKey } from '#lib/catalog.js';
import { LEVELS } from '#lib/person-edit.js';
import type { Action, Person, SetupKey, SheetTrainingJobKey } from '#lib/rota-types.js';
import {
	CREATIVE_ROTA_YES,
	ROSTER_FIELDS,
	ROSTER_FIELD_WORDS,
	ROSTER_STATUSES,
	SETUP_KEYS,
	SETUP_WORDS,
	type RosterField
} from '#lib/roster-edit.js';
import { hasJobList } from '#lib/team-reach.js';
import { emailsOf } from './av-rota.js';
import { audit, listPeople } from './db.js';
import { clearProblem } from './mail-events.js';
import { callAction, type SheetEnv } from './sheet.js';

export interface RosterDeps {
	env: SheetEnv;
	db: D1Database;
	fetcher?: typeof fetch;
	/** Ask for a fresh copy of the Sheet after a write (queued in the realtime room). */
	refresh?: () => Promise<unknown>;
}

export type RosterOutcome =
	| { ok: true; message: string; rota?: string }
	| {
			ok: false;
			status: number;
			message: string;
			/** The field or key that was refused, so the page can show it beside that field. */
			field?: string;
			/** What the Sheet holds now, when it refused because someone else changed it. */
			current?: string;
			/** Who already has that name or address, so the form can open them (an AV leader's form only). */
			person?: { rota: string; name: string };
	  };
type Refused = Extract<RosterOutcome, { ok: false }>;

const STATUS: Record<string, number> = {
	moved: 409,
	stale: 409,
	invalid: 400,
	full: 409,
	forbidden: 403,
	not_found: 404
};

const text = (f: FormData, k: string) => String(f.get(k) ?? '').trim();
const bad = (message: string, field?: string): Refused => ({
	ok: false,
	status: 400,
	message,
	field
});

/** The coordinator-facing words for a refusal. `label` names the field that was refused. */
function refusal(
	reason: string,
	label: string,
	current: string | undefined,
	message: string | undefined
): string {
	const fixture = message?.includes('fixture');
	switch (reason) {
		case 'stale':
			return `Someone changed ${label} while you were editing. It now says "${current || 'blank'}". Your choice is still showing: save again to replace theirs.`;
		case 'invalid': {
			// The hub's own answers are whole sentences; only a bare reason needs the field's name first.
			const said = message && !message.includes('"by"') ? message : 'that value is not allowed';
			return /[.?!]$/.test(said) ? said : `${label}: ${said}.`;
		}
		case 'full':
			return `${message ?? 'There is no free row'}. Ask an admin.`;
		case 'forbidden':
			return fixture
				? 'This copy of the hub has no rota to save to, so nothing was saved.'
				: 'You cannot change this. Only AV leaders can.';
		case 'not_found':
			return 'That person or row is no longer in the rota. The page now shows the latest copy.';
		case 'unknown_action':
			return 'The hub cannot do this yet, so nothing was changed.';
		case 'locked':
			return 'The rota is busy with another change. Please try again in a moment.';
		case 'moved':
			// Contract 1.15: the script stopped keeping this Creative cell; the hub switch is off.
			return "The Creative rota is kept in the hub now, and the hub's switch for it is off, so nothing was changed. Ask an admin.";
		default:
			return 'The rota could not be saved just now, so nothing was changed. Please try again.';
	}
}

async function refreshQuietly(deps: RosterDeps) {
	try {
		await deps.refresh?.();
	} catch (e) {
		// The Sheet's own "changed" ping will bring D1 up to date shortly anyway.
		console.error('[roster] refresh after write failed', (e as Error).message);
	}
}

/** Send one action; audit it (never an email address or a full name); describe a refusal. */
export async function send(
	deps: RosterDeps,
	by: string,
	action: Action,
	detail: Record<string, unknown>,
	label: string,
	field?: string
): Promise<{ ok: true; rota?: string } | Refused> {
	const res = await callAction(deps.env, action);
	if (res.ok) {
		await audit(deps.db, by, action.action, detail);
		return { ok: true, rota: res.rota };
	}
	const current =
		res.current === undefined || res.current === null ? undefined : String(res.current);
	await audit(deps.db, by, `${action.action}:refused`, { ...detail, reason: res.reason });
	return {
		ok: false,
		status: STATUS[res.reason] ?? 503,
		message: refusal(res.reason, label, current, res.message),
		field: res.field ?? field,
		current
	};
}

/**
 * One person's edit sheet: the fields that differ from what the page showed (`expected_<field>`)
 * go to the Sheet one at a time, each with its own `expected`. Stops at the first refusal and says
 * which field, so nothing after it is sent.
 */
export async function runPersonEdit(
	form: FormData,
	by: string,
	deps: RosterDeps
): Promise<RosterOutcome> {
	const name = text(form, 'name');
	if (!name) return bad('Pick a person first.');
	const sent: string[] = [];
	for (const field of ROSTER_FIELDS) {
		if (!form.has(field)) continue;
		const value = String(form.get(field) ?? '').trim();
		const expected = String(form.get(`expected_${field}`) ?? '').trim();
		if (value === expected) continue;
		if (value.length > 200) return bad('That is too long for one cell.', field);
		if (field === 'status' && !(ROSTER_STATUSES as readonly string[]).includes(value)) {
			return bad('Status is On rota or Not on rota.', field);
		}
		if (field === 'getsRota' && value !== 'Yes' && value !== 'No' && value !== '') {
			return bad('Gets the rota email is Yes or No.', field);
		}
		if (field === 'creativeRota' && value !== CREATIVE_ROTA_YES && value !== '') {
			return bad('Creative rota is Yes or No.', field);
		}
		const label = ROSTER_FIELD_WORDS[field as RosterField];
		const r = await send(
			deps,
			by,
			{ action: 'setRosterField', by, name, field, value, expected },
			// An email address is never copied into the audit log.
			field === 'email' ? { name, field } : { name, field, value },
			label,
			field
		);
		if (!r.ok) {
			if (sent.length) await refreshQuietly(deps);
			return r;
		}
		sent.push(label);
		// A new address starts clean: the old one's bounce or complaint no longer applies.
		if (field === 'email') await clearProblem(deps.db, name).catch(() => {});
	}
	if (!sent.length) return { ok: true, message: `Nothing changed for ${name}.` };
	await refreshQuietly(deps);
	return { ok: true, message: `Saved for ${name}: ${sent.join(', ').toLowerCase()}.` };
}

/** Somebody here already with this whole name or this address, by name. */
async function alreadyHere(db: D1Database, name: string, email: string): Promise<Refused | null> {
	const low = (s: string) => s.trim().replace(/\s+/g, ' ').toLowerCase();
	const people = await listPeople(db);
	const who = (p: Person) => ({ rota: p.rota, name: p.full.trim() || p.rota });
	const same = people.find((p) => low(p.full) === low(name));
	if (same) return { ...bad(`${who(same).name} is already here.`, 'name'), person: who(same) };
	const typed = emailsOf(email);
	const has = people.find((p) => emailsOf(p.email).some((e) => typed.includes(e)));
	return has
		? { ...bad(`${who(has).name} already has that email address.`, 'email'), person: who(has) }
		: null;
}

/**
 * "Add someone": a full name, an email, services; Not on rota unless `onRota` is ticked. `av`: an AV
 * leader's own form, which may also say what they can do (`level_<job>`: Training or Trained) and is
 * told by name who already has that name or address. The band's form is neither.
 */
export async function runAddPerson(
	form: FormData,
	by: string,
	deps: RosterDeps,
	av = false
): Promise<RosterOutcome> {
	const name = text(form, 'name').replace(/\s+/g, ' ');
	const email = text(form, 'email');
	const services = text(form, 'services');
	if (name.length < 2) return bad('Add their full name.', 'name');
	if (!email) return bad('Add their email address.', 'email');
	if (name.length > 80 || email.length > 200) return bad('That is too long.', 'name');
	const onRota = form.has('onRota');
	const here = av ? await alreadyHere(deps.db, name, email) : null;
	if (here) return here;
	const r = await send(
		deps,
		by,
		{
			action: 'addRosterPerson',
			by,
			name,
			email,
			...(services ? { services } : {}),
			status: onRota ? 'On rota' : 'Not on rota'
		},
		// No full name or address in the audit log: the rota name the Sheet chose is enough.
		{ services: services || 'Both', status: onRota ? 'On rota' : 'Not on rota' },
		'Name',
		'name'
	);
	if (!r.ok) return r;
	const shown = r.rota ?? name;
	// What they can do, in the same press: each is the write the training list makes.
	const marks: string[] = [];
	const missed: string[] = [];
	for (const job of av ? catalog().jobs.filter((j) => j.team === 'av' && !j.retired) : []) {
		const value = LEVELS.find((l) => l === text(form, `level_${job.key}`));
		if (!value || value === 'Not trained') continue;
		const m = await send(
			deps,
			by,
			{
				action: 'setTraining',
				by,
				name,
				job: job.key as SheetTrainingJobKey,
				value,
				expected: ''
			},
			{ name: shown, job: job.key, value },
			job.name
		);
		if (!m.ok) missed.push(job.name);
		else marks.push(`${value === 'Trained' ? 'trained on' : 'learning'} ${job.name}`);
	}
	// "Put them on the Creative rota" (an enquiry that asked for Photo or Video): Roster S, the
	// same write the Creative People page makes, with `expected` empty as a new row has it.
	let creative = '';
	if (form.has('creativeRota') && r.rota) {
		const c = await send(
			deps,
			by,
			{
				action: 'setRosterField',
				by,
				name: r.rota,
				field: 'creativeRota',
				value: CREATIVE_ROTA_YES,
				expected: ''
			},
			{ name: r.rota, field: 'creativeRota', value: CREATIVE_ROTA_YES },
			ROSTER_FIELD_WORDS.creativeRota,
			'creativeRota'
		);
		creative = c.ok
			? ' They are on the Creative schedule too.'
			: ' The Creative schedule did not take them: add them on the Creative team.';
	}
	await refreshQuietly(deps);
	return {
		ok: true,
		rota: shown,
		message:
			[
				`${shown} is added${marks.length ? `: ${marks.join(', ')}` : ''}.`,
				...(onRota ? [] : ['They are not on the schedule yet.']),
				...(missed.length ? [`${missed.join(', ')} did not save: mark it again.`] : [])
			].join(' ') + creative
	};
}

/** Setup: the services' names and times and the swap date. Only changed values are sent. */
export async function runSetupEdit(
	form: FormData,
	by: string,
	deps: RosterDeps
): Promise<RosterOutcome> {
	const sent: string[] = [];
	for (const key of SETUP_KEYS) {
		if (!form.has(key)) continue;
		const value = String(form.get(key) ?? '').trim();
		const expected = String(form.get(`expected_${key}`) ?? '').trim();
		if (value === expected) continue;
		if (value.length > 60) return bad('That is too long.', key);
		const label = SETUP_WORDS[key as SetupKey];
		const r = await send(
			deps,
			by,
			{ action: 'setSetupValue', by, key: key as SetupKey, value, expected },
			{ key, value },
			label,
			key
		);
		if (!r.ok) {
			if (sent.length) await refreshQuietly(deps);
			return r;
		}
		sent.push(label);
	}
	if (!sent.length) return { ok: true, message: 'Nothing changed.' };
	await refreshQuietly(deps);
	return { ok: true, message: `Saved: ${sent.join(', ').toLowerCase()}.` };
}

/** The jobs of one team whose number was changed in a service type's sheet. */
export function typeCounts(form: FormData, team: 'av' | 'creative' | 'worship') {
	const counts: Record<string, number> = {};
	const expected: Record<string, number> = {};
	const prefix = `need_${team}_`;
	for (const [field, value] of form.entries()) {
		if (!field.startsWith(prefix)) continue;
		const job = field.slice(prefix.length);
		const was = text(form, `was_${team}_${job}`);
		if (String(value).trim() === was) continue;
		counts[job] = Number(value);
		expected[job] = Number(was);
	}
	return { counts, expected };
}

/** The band seats whose "nice to have" tick was changed in a sheet. */
function bandOptional(form: FormData) {
	const optional: Record<string, boolean> = {};
	for (const [field, was] of form.entries()) {
		if (!field.startsWith('was_optional_')) continue;
		const job = field.slice('was_optional_'.length);
		const is = form.has(`optional_${job}`);
		if (is !== (was === '1')) optional[job] = is;
	}
	return optional;
}

/** Whether a sheet changed anything of the band's (its route checks `jobs.worship` for it). */
export function bandChanged(form: FormData): boolean {
	return (
		Object.keys(typeCounts(form, 'worship').counts).length > 0 ||
		Object.keys(bandOptional(form)).length > 0 ||
		bandWordsChanged(form)
	);
}

const bandWordsChanged = (form: FormData) =>
	['callTime', 'rehearsal'].some(
		(f) => form.has(f) && text(form, f) !== text(form, `expected_${f}`)
	);

/**
 * The band's side of a sheet: seats through the catalogue's writer, the usual call time and
 * rehearsal words through the band's. Returns a refusal, or whether anything was sent.
 */
async function saveBand(
	form: FormData,
	type: string,
	by: string,
	deps: RosterDeps,
	when: { scope?: 'date' | 'later'; date?: string; includeChanged?: boolean }
): Promise<{ refused: RosterOutcome & { ok: false } } | { sent: boolean }> {
	const { counts, expected } = typeCounts(form, 'worship');
	const optional = bandOptional(form);
	let sent = false;
	if (Object.keys(counts).length || Object.keys(optional).length) {
		const r = await send(
			deps,
			by,
			{
				action: 'setTypeJobs',
				by,
				type: type as ServiceKey,
				team: 'worship',
				counts,
				expected,
				optional,
				...when
			},
			{ type, team: 'worship', counts, scope: when.scope, date: when.date },
			'These numbers'
		);
		if (!r.ok) return { refused: r };
		sent = true;
	}
	if (bandWordsChanged(form)) {
		await setKindDefaults(deps.db, {
			kind: type,
			callTime: text(form, 'callTime'),
			rehearsal: text(form, 'rehearsal'),
			by
		});
		sent = true;
	}
	return { sent };
}

/** The special services' usual band (Rota setup, "Special services"). */
export async function runSpecialBand(
	form: FormData,
	by: string,
	deps: RosterDeps
): Promise<RosterOutcome> {
	const r = await saveBand(form, 'special', by, deps, {});
	if ('refused' in r) return r.refused;
	if (!r.sent) return { ok: true, message: 'Nothing changed.' };
	await refreshQuietly(deps);
	return { ok: true, message: 'Saved the band for special services.' };
}

/**
 * One service type's sheet (Rota setup, "Service types"): the shared words first, then each team's
 * numbers, each only when changed. The route checks each team's capability before this runs.
 */
export async function runServiceType(
	form: FormData,
	by: string,
	deps: RosterDeps
): Promise<RosterOutcome> {
	const key = text(form, 'key');
	const version = Number(text(form, 'version'));
	const name = text(form, 'name');
	const placeId = text(form, 'place');
	const streamed = form.has('streamed');
	const time = form.has('time') ? text(form, 'time') : undefined;
	if (!name) return bad('Give the service a name.', 'name');
	// The sheet asks which dates a new time, place or number is for; `date` is a coming Sunday.
	const scope = text(form, 'scope') as '' | 'date' | 'later';
	const date = text(form, 'date');
	const includeChanged = form.has('includeChanged');
	const newPlace = placeId !== text(form, 'expected_place');
	const newTime = time !== undefined && time !== text(form, 'expected_time');
	const shared =
		!form.has('expected_name') ||
		name !== text(form, 'expected_name') ||
		streamed !== (text(form, 'expected_streamed') === '1') ||
		(!scope && (newPlace || newTime));
	let sent = false;
	// Each write of the type raises its version.
	let next = version;
	if (shared) {
		const r = await send(
			deps,
			by,
			scope
				? { action: 'setServiceType', by, key, version, name, streamed }
				: { action: 'setServiceType', by, key, version, name, placeId, streamed, time },
			{ key, name, place: placeId, streamed, time },
			'This service',
			'name'
		);
		if (!r.ok) return r;
		sent = true;
		next++;
	}
	if (scope && (newPlace || newTime)) {
		const r = await send(
			deps,
			by,
			{
				action: 'setServiceWhen',
				by,
				key,
				version: next,
				scope,
				date,
				includeChanged,
				...(newTime ? { time } : {}),
				...(newPlace ? { placeId } : {})
			},
			{ key, scope, date, place: newPlace ? placeId : undefined, time: newTime ? time : undefined },
			'This service'
		);
		if (!r.ok) {
			if (sent) await refreshQuietly(deps);
			return r;
		}
		sent = true;
		next++;
	}
	for (const team of ['av', 'creative'] as const) {
		const { counts, expected } = typeCounts(form, team);
		if (!Object.keys(counts).length) continue;
		const r = await send(
			deps,
			by,
			{
				action: 'setTypeJobs',
				by,
				type: key,
				team,
				counts,
				expected,
				...(scope ? { scope, date, includeChanged } : {})
			},
			{ type: key, team, counts, scope, date },
			'These numbers'
		);
		if (!r.ok) {
			if (sent) await refreshQuietly(deps);
			return r;
		}
		sent = true;
	}
	const band = await saveBand(form, key, by, deps, scope ? { scope, date, includeChanged } : {});
	if ('refused' in band) {
		if (sent) await refreshQuietly(deps);
		return band.refused;
	}
	sent ||= band.sent;
	// Which Sundays an added service is on, from a date on.
	const rule = text(form, 'repeat');
	if (rule && rule !== text(form, 'expected_repeat')) {
		const r = await send(
			deps,
			by,
			{
				action: 'setServiceRepeat',
				by,
				key,
				version: next,
				rule,
				from: text(form, 'repeatFrom')
			},
			{ key, rule },
			'This service'
		);
		if (!r.ok) {
			if (sent) await refreshQuietly(deps);
			return r;
		}
		sent = true;
	}
	if (!sent) return { ok: true, message: 'Nothing changed.' };
	await refreshQuietly(deps);
	return { ok: true, message: `Saved ${name}.` };
}

/** "Put back": one date goes back to what its service usually has, for the caller's teams. */
export async function runPutBack(
	form: FormData,
	by: string,
	deps: RosterDeps,
	teams: string[]
): Promise<RosterOutcome> {
	const type = text(form, 'key');
	const date = text(form, 'date');
	const r = await send(
		deps,
		by,
		{ action: 'putBack', by, type, date, teams },
		{ type, date },
		'This date'
	);
	if (!r.ok) return r;
	await refreshQuietly(deps);
	return { ok: true, message: 'Put back.' };
}

/** A special's numbers as sent, zeros kept; undefined when the form carries none. */
function specialCounts(form: FormData): Record<string, number> | undefined {
	const counts: Record<string, number> = {};
	for (const [field, value] of form.entries()) {
		const m = /^need_(?:av|creative)_(.+)$/.exec(field);
		if (m) counts[m[1]] = Number(value);
	}
	return Object.keys(counts).length ? counts : undefined;
}

/** The job numbers of a new service's form: `need_<team>_<job>`, zeros left out. */
export function newCounts(form: FormData): Record<string, number> {
	const counts: Record<string, number> = {};
	for (const [field, value] of form.entries()) {
		const m = /^need_(?:av|creative)_(.+)$/.exec(field);
		if (m && Number(value)) counts[m[1]] = Number(value);
	}
	return counts;
}

/** "Add a service": a new weekly service from a date. The route checks each team's capability. */
export async function runAddService(
	form: FormData,
	by: string,
	deps: RosterDeps
): Promise<RosterOutcome> {
	const name = text(form, 'name');
	if (!name) return bad('Give the service a name.', 'name');
	const words = {
		name,
		time: text(form, 'time'),
		placeId: text(form, 'place'),
		streamed: form.has('streamed'),
		from: text(form, 'from'),
		counts: newCounts(form),
		...(text(form, 'repeat') ? { repeat: text(form, 'repeat') } : {})
	};
	const r = await send(deps, by, { action: 'addService', by, ...words }, words, 'This service');
	if (!r.ok) return r;
	await refreshQuietly(deps);
	return { ok: true, message: `Added ${name}.` };
}

/** Stop an added service, or bring it back. */
export async function runRetireService(
	form: FormData,
	by: string,
	deps: RosterDeps
): Promise<RosterOutcome> {
	const key = text(form, 'key');
	const retired = text(form, 'op') === 'stop';
	const name = text(form, 'name') || 'the service';
	const r = await send(
		deps,
		by,
		{ action: 'retireService', by, key, retired },
		{ key, retired },
		'This service'
	);
	if (!r.ok) return r;
	await refreshQuietly(deps);
	return { ok: true, message: retired ? `Stopped ${name}.` : `${name} is back.` };
}

/** The places list: `op` is add, rename, up, down, retire or restore. */
export async function runPlace(
	form: FormData,
	by: string,
	deps: RosterDeps
): Promise<RosterOutcome> {
	const op = text(form, 'op');
	const id = text(form, 'id');
	const name = text(form, 'name');
	const expected = text(form, 'expected');
	let action: Action;
	let done: string;
	if (op === 'add') {
		action = { action: 'addPlace', by, name };
		done = `${name} is in the list.`;
	} else if (op === 'rename') {
		action = { action: 'renamePlace', by, id, name, expected };
		done = `Renamed to ${name}.`;
	} else if (op === 'up' || op === 'down') {
		action = { action: 'movePlace', by, id, dir: op === 'up' ? -1 : 1 };
		done = 'Moved.';
	} else if (op === 'retire' || op === 'restore') {
		action = { action: 'retirePlace', by, id, retired: op === 'retire' };
		done = op === 'retire' ? 'No longer used. Older entries keep it.' : 'Back in the list.';
	} else return bad('Nothing to do.');
	const r = await send(deps, by, action, { op, id, name }, 'This place', 'name');
	if (!r.ok) return r;
	await refreshQuietly(deps);
	return { ok: true, message: done };
}

/** A team's jobs (Rota setup > Jobs): `op` is add, save, up, down, retire or restore. */
export async function runJob(form: FormData, by: string, deps: RosterDeps): Promise<RosterOutcome> {
	const op = text(form, 'op');
	// The same team the route checked the capability for.
	const picked = text(form, 'team');
	// A team that has no job list is refused here, never read as AV (docs/TEAMS-AS-DATA-AUDIT.md, slice 3).
	const team = hasJobList(picked) ? picked : null;
	if (!team) return bad('That team has no job list.', 'team');
	const key = text(form, 'key');
	const name = text(form, 'name');
	const words = {
		name,
		hue: text(form, 'hue') || undefined,
		icon: text(form, 'icon') || undefined,
		arriveMinutes: form.has('arrive') ? Number(text(form, 'arrive')) : undefined,
		dayWide: form.has('dayWide'),
		part: text(form, 'part') || undefined
	};
	let action: Action;
	let done: string;
	if (op === 'add') {
		action = { action: 'addJob', by, team, ...words };
		done = `${name} is in the list.`;
	} else if (op === 'save') {
		const version = Number(text(form, 'version'));
		action = { action: 'setJob', by, team, key, version, ...words };
		done = `Saved ${name}.`;
	} else if (op === 'up' || op === 'down') {
		action = { action: 'moveJob', by, team, key, dir: op === 'up' ? -1 : 1 };
		done = 'Moved.';
	} else if (op === 'retire' || op === 'restore') {
		action = { action: 'retireJob', by, team, key, retired: op === 'retire' };
		done = op === 'retire' ? 'No longer used.' : 'Back in the list.';
	} else return bad('Nothing to do.');
	const r = await send(deps, by, action, { op, team, key, name }, 'This job', 'name');
	if (!r.ok) return r;
	await refreshQuietly(deps);
	return { ok: true, message: done };
}

/**
 * "Add a special service": a day, a name, times; `type` is the service type it starts from, and
 * `need_<team>_<job>` its own numbers (zeros kept: they take a job off).
 */
export async function runAddSpecial(
	form: FormData,
	by: string,
	deps: RosterDeps
): Promise<RosterOutcome> {
	const date = text(form, 'date');
	const name = text(form, 'name');
	const times = text(form, 'times');
	const type = text(form, 'type') === 'cont' ? 'cont' : 'trad';
	// '' = where that service meets, `other` = words typed here, anything else a saved place.
	const picked = text(form, 'place');
	const placeOther = picked === 'other' ? text(form, 'placeOther') : '';
	const place = picked === 'other' ? '' : picked;
	if (picked === 'other' && !placeOther) return bad('Say where it is.', 'placeOther');
	if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return bad('Pick the day.', 'date');
	if (name.length < 2) return bad('Add a name for the service.', 'name');
	if (name.length > 40 || times.length > 80) return bad('That is too long.', 'name');
	const counts = specialCounts(form);
	const rule = text(form, 'repeat');
	if (rule) {
		const words = {
			name,
			type: type as 'trad' | 'cont',
			from: date,
			rule,
			counts: counts ?? {},
			...(times ? { times } : {}),
			...(text(form, 'until') ? { until: text(form, 'until') } : {}),
			...(place ? { place } : {}),
			...(placeOther ? { placeOther } : {})
		};
		const made = await send(
			deps,
			by,
			{ action: 'addRepeat', by, ...words },
			words,
			'Repeating service',
			'name'
		);
		if (!made.ok) return made;
		await refreshQuietly(deps);
		return { ok: true, message: `${name} now repeats. Its dates are on the Schedule.` };
	}
	const r = await send(
		deps,
		by,
		{
			action: 'addSpecialService',
			by,
			date,
			name,
			...(times ? { times } : {}),
			type,
			...(counts ? { counts } : {}),
			...(place ? { place } : {}),
			...(placeOther ? { placeOther } : {})
		},
		{ date, name, times, type, counts, ...(picked ? { place: placeOther || place } : {}) },
		'Special service',
		'name'
	);
	if (!r.ok) return r;
	await refreshQuietly(deps);
	return { ok: true, message: `${name} is on the Schedule for ${date}.` };
}

/** No more dates of a repeating special. */
export async function runStopRepeat(
	form: FormData,
	by: string,
	deps: RosterDeps
): Promise<RosterOutcome> {
	const id = text(form, 'id');
	const version = Number(text(form, 'version'));
	const name = text(form, 'name') || 'It';
	const r = await send(deps, by, { action: 'stopRepeat', by, id, version }, { id }, 'This repeat');
	if (!r.ok) return r;
	await refreshQuietly(deps);
	return { ok: true, message: `${name} no longer repeats.` };
}

/** Skip one special date, or bring it back. */
export async function runSpecialOff(
	form: FormData,
	by: string,
	deps: RosterDeps
): Promise<RosterOutcome> {
	const id = text(form, 'id');
	const off = text(form, 'op') === 'off';
	const r = await send(
		deps,
		by,
		{ action: 'setSpecialOff', by, id, off },
		{ id, off },
		'This date'
	);
	if (!r.ok) return r;
	await refreshQuietly(deps);
	return { ok: true, message: off ? 'Taken off the Schedule.' : 'Back on the Schedule.' };
}
