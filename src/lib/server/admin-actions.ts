// Write side of the coordinator area. Every change goes to the Sheet as a contract
// action (docs/sheet-contract.md) with `expected` where the contract has it; D1 is
// only refreshed afterwards from the Sheet, never written directly.
import { DRAFT_CELLS, type Action, type DraftCell, type SlotKey } from '#lib/rota-types.js';
import {
	SLOT_INFO,
	cellKey,
	isSheetTrainingJob,
	shown,
	type SheetTrainingJob
} from '#lib/admin-info.js';
import { catalog, onSundayRota, serviceIds, serviceKeyOf } from '#lib/catalog.js';
import { isSlotKey } from '#lib/slots.js';
import { hubSetDay, sheetAnswer } from './away-dates.js';
import { audit, getMeta, getService } from './db.js';
import { callAction, type SheetEnv } from './sheet.js';

// 'draft' is one Draft Rota cell (contract 1.9 setDraftCell): never the Schedule.
export const EDIT_KINDS = [
	'slot',
	'note',
	'standby',
	'learning',
	'away',
	'training',
	'draft',
	// One more seat on one date (`addSeat`).
	'seat'
] as const;
export type EditKind = (typeof EDIT_KINDS)[number];

export interface EditDeps {
	env: SheetEnv;
	db: D1Database;
	fetcher?: typeof fetch;
	/** Ask for a fresh copy of the Sheet after a write (queued in the realtime room). */
	refresh?: () => Promise<unknown>;
	/**
	 * The `by` the Sheet hears, when it is not the person (a Creative lead's checked Photo or Video
	 * write goes as a Setup C10 name: sheet-by.ts). The audit row always keeps the person.
	 */
	sheetBy?: string;
}

export type EditOutcome =
	| { ok: true; key: string; value: string }
	| {
			ok: false;
			status: number;
			key: string;
			/** The value the coordinator chose; the page keeps showing it. */
			value: string;
			message: string;
			/** What the Sheet holds now, when it refused because someone else changed it. */
			current?: string;
	  };

function asText(v: unknown): string | undefined {
	if (v === undefined || v === null) return undefined;
	if (Array.isArray(v)) return v.join(', ');
	if (typeof v === 'object') return JSON.stringify(v);
	return String(v);
}

/** "2 minutes ago", "3 hours ago", or '' when it is older than a day or unreadable. */
export function agoWords(when: string, now: number): string {
	const mins = Math.round((now - Date.parse(when)) / 60_000);
	if (!Number.isFinite(mins) || mins < 0 || mins >= 24 * 60) return '';
	if (mins < 1) return 'just now';
	if (mins < 60) return `${mins} minute${mins === 1 ? '' : 's'} ago`;
	const hours = Math.round(mins / 60);
	return `${hours} hour${hours === 1 ? '' : 's'} ago`;
}

/**
 * Who changed a Schedule job, from the Sheet's own Schedule changes log as the rota copy has
 * it: the newest entry for that Sunday and job whose "now" is what the Sheet holds. Read only,
 * and null whenever the log has not caught up, so the message falls back to "Someone".
 */
export function whoChanged(
	log: Record<string, string>[],
	date: string,
	slot: SlotKey,
	current: string,
	now = Date.now()
): { by: string; ago: string } | null {
	const job = `${SLOT_INFO[slot].service} ${SLOT_INFO[slot].word}`;
	const hit = log.find((e) => e.date === date && e.job === job && (e.now ?? '') === current);
	const by = (hit?.by ?? '').replace(/\s*\(.*\)\s*$/, '').trim();
	if (!hit || !by) return null;
	return { by, ago: agoWords(hit.when ?? '', now) };
}

async function staleWho(
	db: D1Database,
	action: Action,
	current: string | undefined
): Promise<{ by: string; ago: string } | null> {
	if (action.action !== 'setSlot' || current === undefined) return null;
	try {
		const row = await getService(db, action.id);
		if (!row) return null;
		const { results } = await db
			.prepare(`SELECT data FROM logs WHERE kind = 'changes' ORDER BY pos LIMIT 30`)
			.all<{ data: string }>();
		const log = results.map((r) => JSON.parse(r.data) as Record<string, string>);
		return whoChanged(log, row.date, action.slot, current);
	} catch {
		return null;
	}
}

function refusal(
	reason: string,
	current: string | undefined,
	fallback: string | undefined,
	kind: EditKind,
	who: { by: string; ago: string } | null = null
): string {
	const now = kind === 'slot' || kind === 'draft' ? shown(current ?? '') : current || 'blank';
	switch (reason) {
		case 'stale':
			return `${
				who
					? `${who.by} changed this${who.ago ? ` ${who.ago}` : ''}.`
					: 'Someone changed this while you were choosing.'
			} It now says "${now}". Your choice is still showing: save it again to replace theirs, or use theirs.`;
		case 'invalid':
			// Adding a seat says why in its own words; a cell only says to pick from the list.
			return kind === 'seat' && fallback
				? fallback
				: 'That value is not allowed here. Pick one from the list.';
		case 'forbidden':
			return fallback?.includes('fixture')
				? 'This copy of the hub has no rota to save to, so nothing was saved.'
				: 'You cannot change this. Only AV leaders can.';
		case 'not_found':
			return 'That row is no longer in the rota. The page now shows the latest copy.';
		case 'locked':
			return 'The rota is busy with another change. Please try again in a moment.';
		case 'moved':
			// Contract 1.15: the script stopped keeping this Creative cell; the hub switch is off.
			return "The Creative rota is kept in the hub now, and the hub's switch for it is off, so nothing was changed. Ask an admin.";
		default:
			return 'The rota could not be saved just now, so nothing was changed. Please try again.';
	}
}

const STATUS: Record<string, number> = {
	moved: 409,
	stale: 409,
	invalid: 400,
	forbidden: 403,
	not_found: 404
};

const MAX_TEXT = 500;

const text = (f: FormData, k: string) => String(f.get(k) ?? '');

/** Turn a submitted cell form into a contract action, or say what is wrong with it. */
export function parseEdit(
	kind: EditKind,
	f: FormData,
	by: string,
	/** The synced `trainingJobs` (meta): Photo and Video are accepted only when the Sheet lists them. */
	extraTrainingJobs?: readonly string[] | null
): { action: Action; key: string; value: string } | { error: string; key: string; value: string } {
	const id = text(f, 'id');
	const value = text(f, 'value');
	const expected = f.has('expected') ? text(f, 'expected') : undefined;
	const bad = (error: string, key: string) => ({ error, key, value });
	if (value.length > MAX_TEXT) return bad('That is too long for one cell.', kind);

	if (kind === 'training') {
		const name = text(f, 'name');
		const job = text(f, 'job');
		const key = cellKey.training(name, job);
		// Photo and Video go to the Sheet only when its Training tab has those columns (contract 1.7).
		// A job added in the hub has its own marks (`job_marks`), whatever the Sheet lists.
		const added = !onSundayRota(job) && catalog().jobs.some((j) => j.key === job);
		if (!name || !(added || isSheetTrainingJob(job, extraTrainingJobs))) {
			return bad('That training mark is not one the rota has.', key);
		}
		return {
			action: {
				action: 'setTraining',
				by,
				name,
				job: job as SheetTrainingJob,
				value,
				expected
			},
			key,
			value
		};
	}

	if (!id) return bad('That row is missing its date.', kind);
	if (kind === 'seat') {
		const seat = text(f, 'seat');
		const [part, job] = seat.split(' ');
		const key = cellKey.seat(id, seat);
		if (!(part === 'day' || serviceIds().map(serviceKeyOf).includes(part)) || !job) {
			return bad('Pick a job from the list.', key);
		}
		return { action: { action: 'addSeat', by, id, part, job }, key, value: seat };
	}
	if (kind === 'draft') {
		const slot = text(f, 'slot');
		const key = cellKey.draft(id, slot);
		if (!(DRAFT_CELLS as readonly string[]).includes(slot)) {
			return bad('That is not a cell the Draft Rota has.', key);
		}
		return {
			action: { action: 'setDraftCell', by, id, slot: slot as DraftCell, value, expected },
			key,
			value
		};
	}
	if (kind === 'slot') {
		const slot = text(f, 'slot');
		const key = cellKey.slot(id, slot);
		if (!isSlotKey(slot)) {
			return bad('That job is not one the Schedule has.', key);
		}
		return {
			action: { action: 'setSlot', by, id, slot, value, expected },
			key,
			value
		};
	}
	if (kind === 'away') {
		const person = text(f, 'person');
		const key = cellKey.away(id, person);
		if (!person) return bad('Pick a name first.', key);
		const away = text(f, 'away') !== 'false';
		return { action: { action: 'setAway', by, id, person, away }, key, value: String(away) };
	}
	const name = { note: 'setNote', standby: 'setStandby', learning: 'setLearning' } as const;
	return {
		action: { action: name[kind], by, id, value, expected },
		key: cellKey[kind](id),
		value
	};
}

/** Parse, send to the Sheet, ask for a fresh copy on success, and describe the result. */
export async function runEdit(
	kind: EditKind,
	form: FormData,
	by: string,
	deps: EditDeps
): Promise<EditOutcome> {
	const extra = kind === 'training' ? (await getMeta(deps.db))?.trainingJobs : undefined;
	const parsed = parseEdit(kind, form, deps.sheetBy ?? by, extra);
	if ('error' in parsed) {
		return { ok: false, status: 400, key: parsed.key, value: parsed.value, message: parsed.error };
	}
	const { action, key, value } = parsed;
	// Hub first: a coordinator's "Mark away" is kept in D1 before the rota's own record hears of
	// it, and the row records what that said.
	let hubIds: number[] | null = null;
	if (action.action === 'setAway') {
		const row = await getService(deps.db, action.id);
		if (row) {
			const hub = await hubSetDay(deps.db, {
				person: action.person,
				date: row.date,
				away: action.away,
				by,
				source: 'coordinator'
			});
			hubIds = hub.ids;
		}
	}
	const res = await callAction(deps.env, action);
	if (hubIds) await sheetAnswer(deps.db, hubIds, res);
	if (res.ok) {
		await audit(deps.db, by, action.action, { key, value });
		try {
			await deps.refresh?.();
		} catch (e) {
			// The Sheet's own "changed" ping will bring D1 up to date shortly anyway.
			console.error('[admin] refresh after write failed', (e as Error).message);
		}
		return { ok: true, key, value };
	}
	const current = asText(res.current);
	const who = res.reason === 'stale' ? await staleWho(deps.db, action, current) : null;
	await audit(deps.db, by, `${action.action}:refused`, { key, value, reason: res.reason });
	return {
		ok: false,
		status: STATUS[res.reason] ?? 503,
		key,
		value,
		message:
			refusal(res.reason, current, res.message, kind, who) +
			(hubIds ? ' It is kept in the hub.' : ''),
		current
	};
}

/**
 * Put `person` into an open slot (the coordinator's "Put them in"): setSlot with expected '',
 * so a slot filled meanwhile is refused, never overwritten. Used by /admin `fillNow` (a
 * decline's suggested cover) and `acceptOffer` (a volunteer's "I can do this").
 */
export async function fillOpenSlot(
	deps: EditDeps,
	by: string,
	input: { id: string; slot: string; person: string }
): Promise<EditOutcome> {
	const form = new FormData();
	form.set('id', input.id);
	form.set('slot', input.slot);
	form.set('value', input.person);
	form.set('expected', '');
	const r = await runEdit('slot', form, by, deps);
	// There is no cell to save again here: say who has the place now.
	return !r.ok && r.status === 409 && r.current
		? { ...r, message: `${r.current} is on it now, so nothing was changed.` }
		: r;
}
