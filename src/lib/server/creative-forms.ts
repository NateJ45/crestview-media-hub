// Check-in and training answers from Creative-only people while the hub keeps the Creative rota
// (docs/CREATIVE-SPLIT-PLAN.md step 8, docs/REFERENCE.md "Creative rota in the hub"; table
// `creative_forms`, migration 0186).
//
// With CREATIVE_IN_HUB on, the Sheet's script (contract 1.15) no longer lists someone who is on
// the Creative rota only, so it refuses their checkIn and trainingUpdate. Those two forms then
// never call the Sheet: the hub keeps the answers here, the Creative Today shows a "Needs you"
// row (`creativeFormsForQueue`), the Creative People page lists them (`listCreativeForms`) and,
// with CREATIVE_EMAILS on, the Creative leads get an alert (creative-mail.ts). Off, nothing here
// is used and both forms go to the Sheet exactly as before.
//
// Kept: services, how often, best way to reach, a note; Photo and Video levels and a note. Never a
// phone number or away dates (Mark away and the directory own those). Audit rows carry the kind
// only. Seen, never deleted. The person is always `locals.rota`.
import type { Person, Training } from '#lib/rota-types.js';
import { audit } from './db.js';
import { creativeInHub, type CreativeEnv } from './creative-rota.js';
import { OFTEN, TRAINING_LEVELS, NOTE_MAX, type FormResult } from './forms.js';

export type CreativeFormKind = 'check-in' | 'training';

export const CREATIVE_FORM_JOBS = [
	{ key: 'photo', label: 'Photo' },
	{ key: 'video', label: 'Video' }
] as const;
export type CreativeFormJob = (typeof CREATIVE_FORM_JOBS)[number]['key'];

export interface CheckInBody {
	services: string;
	often: number;
	contact: string;
	note?: string;
}
export interface TrainingBody {
	photo: string;
	video: string;
	note?: string;
}

/**
 * True when this person's check-in and training answers stay in the hub: the switch is on and
 * they are on the Creative rota but not the AV rota (the script does not know them any more).
 */
export function formsStayInHub(
	env: CreativeEnv | null | undefined,
	me: Pick<Person, 'status' | 'creativeRota'> | null | undefined
): boolean {
	return creativeInHub(env) && !!me?.creativeRota && me.status !== 'On rota';
}

type Built<T> = { ok: true; body: T } | { ok: false; message: string };

const clean = (v: unknown) => (typeof v === 'string' ? v.trim() : '');

function noteOf(v: unknown): { ok: true; value: string } | { ok: false; message: string } {
	const s = clean(v);
	if (s.length > NOTE_MAX)
		return { ok: false, message: `The note is too long (up to ${NOTE_MAX} letters).` };
	return { ok: true, value: s };
}

/** A Creative-only check-in: the same choices as the Sheet's form, no phone and no away dates. */
export function creativeCheckIn(
	f: { services: string; often: string; contact: string; note: string },
	ctx: { servicesChoices: string[]; contactChoices: string[] }
): Built<CheckInBody> {
	if (!f.services || !ctx.servicesChoices.includes(f.services))
		return { ok: false, message: 'Pick a service from the list.' };
	const often = OFTEN.find((o) => String(o.value) === f.often);
	if (!often) return { ok: false, message: 'Pick how often you can help.' };
	if (!f.contact || !ctx.contactChoices.includes(f.contact))
		return { ok: false, message: 'Pick the best way to reach you.' };
	const note = noteOf(f.note);
	if (!note.ok) return note;
	return {
		ok: true,
		body: {
			services: f.services,
			often: often.value,
			contact: f.contact,
			...(note.value ? { note: note.value } : {})
		}
	};
}

/** A Creative-only training answer: Photo and Video, each one of the three levels. */
export function creativeTraining(f: {
	jobs: Record<string, string>;
	note: string;
}): Built<TrainingBody> {
	const levels: string[] = TRAINING_LEVELS.map((l) => l.value);
	for (const j of CREATIVE_FORM_JOBS)
		if (!levels.includes(f.jobs[j.key])) return { ok: false, message: `Pick one for ${j.label}.` };
	const note = noteOf(f.note);
	if (!note.ok) return note;
	return {
		ok: true,
		body: {
			photo: f.jobs.photo,
			video: f.jobs.video,
			...(note.value ? { note: note.value } : {})
		}
	};
}

/** The training form's starting values for a Creative-only person (their Training row). */
export function creativeTrainingDefaults(p: Person | undefined, rows: Training[]) {
	const t = p ? rows.find((r) => r.name === p.full) : undefined;
	const pick = (v: string | undefined) =>
		TRAINING_LEVELS.some((l) => l.value === v) ? (v as string) : '';
	return { jobs: { photo: pick(t?.photo), video: pick(t?.video) }, note: '' };
}

/** Keep one answer for the Creative leads. Never throws: a failure reads as an error. */
export async function storeCreativeForm(
	db: D1Database,
	person: string,
	kind: CreativeFormKind,
	built: Built<CheckInBody | TrainingBody>,
	now = new Date()
): Promise<FormResult> {
	if (!built.ok) return { state: 'invalid', message: built.message };
	if (!person) return { state: 'error', message: 'Only people on the rota can send this.' };
	try {
		await db
			.prepare(`INSERT INTO creative_forms (person, kind, body, created_at) VALUES (?, ?, ?, ?)`)
			.bind(person, kind, JSON.stringify(built.body), now.toISOString())
			.run();
		await audit(db, person, 'creativeForm', { kind });
		return { state: 'ok' };
	} catch {
		return { state: 'error', message: 'Something went wrong. Nothing was saved.' };
	}
}

export interface CreativeFormRow {
	id: number;
	person: string;
	kind: CreativeFormKind;
	at: string;
	seen: boolean;
	/** The answers in words, one line each, for the leads. */
	lines: string[];
}

const levelWords = (v: string) => TRAINING_LEVELS.find((l) => l.value === v)?.label ?? v;

function linesOf(kind: CreativeFormKind, raw: string): string[] {
	let b: Record<string, unknown> = {};
	try {
		b = JSON.parse(raw) as Record<string, unknown>;
	} catch {
		return [];
	}
	const note = clean(b.note);
	if (kind === 'training')
		return [
			`Photo: ${levelWords(clean(b.photo))}`,
			`Video: ${levelWords(clean(b.video))}`,
			...(note ? [`Note: ${note}`] : [])
		];
	const often = OFTEN.find((o) => o.value === Number(b.often))?.label ?? '';
	return [
		`Service: ${clean(b.services)}`,
		`How often: ${often}`,
		`Reach them by: ${clean(b.contact)}`,
		...(note ? [`Note: ${note}`] : [])
	];
}

/** Answers for the Creative People page, newest first (seen ones too, up to `limit`). */
export async function listCreativeForms(db: D1Database, limit = 30): Promise<CreativeFormRow[]> {
	const { results } = await db
		.prepare(
			`SELECT id, person, kind, body, created_at, seen_at FROM creative_forms
			 ORDER BY (seen_at IS NOT NULL), created_at DESC LIMIT ?`
		)
		.bind(limit)
		.all<{
			id: number;
			person: string;
			kind: CreativeFormKind;
			body: string;
			created_at: string;
			seen_at: string | null;
		}>();
	return results.map((r) => ({
		id: r.id,
		person: r.person,
		kind: r.kind,
		at: r.created_at,
		seen: !!r.seen_at,
		lines: linesOf(r.kind, r.body)
	}));
}

/** The unseen answers, oldest first, for the Creative Today's "Needs you" row. */
export async function creativeFormsForQueue(
	db: D1Database
): Promise<{ id: number; person: string; kind: CreativeFormKind; at: string }[]> {
	const { results } = await db
		.prepare(
			`SELECT id, person, kind, created_at AS at FROM creative_forms
			 WHERE seen_at IS NULL ORDER BY created_at LIMIT 50`
		)
		.all<{ id: number; person: string; kind: CreativeFormKind; at: string }>();
	return results;
}

/** "Seen": one guarded write; a second press changes nothing. */
export async function markCreativeFormSeen(
	db: D1Database,
	id: number,
	by: string,
	now = new Date()
): Promise<boolean> {
	const r = await db
		.prepare(`UPDATE creative_forms SET seen_at = ?, seen_by = ? WHERE id = ? AND seen_at IS NULL`)
		.bind(now.toISOString(), by, id)
		.run();
	if (r.meta.changes) await audit(db, by, 'creativeFormSeen', { id });
	return !!r.meta.changes;
}
