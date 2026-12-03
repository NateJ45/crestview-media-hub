// Write side of the coordinator area. Every change goes to the Sheet as a contract
// action (docs/sheet-contract.md) with `expected` where the contract has it; D1 is
// only refreshed afterwards from the Sheet, never written directly.
import {
	DRAFT_CELLS,
	SLOT_KEYS,
	type Action,
	type DraftCell,
	type SlotKey
} from '#lib/rota-types.js';
import { cellKey, isSheetTrainingJob, shown } from '#lib/admin-info.js';
import { hubSetDay, sheetAnswer } from './away-dates.js';
import { hubAway } from './away-store.js';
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
	'draft'
] as const;
export type EditKind = (typeof EDIT_KINDS)[number];

export interface EditDeps {
	env: SheetEnv;
	db: D1Database;
	fetcher?: typeof fetch;
	/** Ask for a fresh copy of the Sheet after a write (queued in the realtime room). */
	refresh?: () => Promise<unknown>;
	/** AWAY_HUB is on (default: the request's switch): "Mark away" is saved in the hub first. */
	hubAway?: boolean;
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

function refusal(
	reason: string,
	current: string | undefined,
	fallback: string | undefined,
	kind: EditKind
): string {
	const now = kind === 'slot' || kind === 'draft' ? shown(current ?? '') : current || 'blank';
	switch (reason) {
		case 'stale':
			return `Someone changed this while you were choosing. It now says "${now}". Your choice is still showing: save it again to replace theirs, or use theirs.`;
		case 'invalid':
			return 'The Sheet does not allow that value here. Pick one from the list.';
		case 'forbidden':
			return fallback?.includes('fixture')
				? 'No rota Sheet is connected here, so nothing can be saved.'
				: 'The rota Sheet says you cannot change this. Only coordinators named in Setup can.';
		case 'not_found':
			return 'That row is no longer in the Sheet. The page now shows the latest copy.';
		case 'locked':
			return 'The Sheet is busy with another change. Please try again in a moment.';
		default:
			return 'Could not reach the rota Sheet, so nothing was changed. Please try again.';
	}
}

const STATUS: Record<string, number> = {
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
		if (!name || !isSheetTrainingJob(job, extraTrainingJobs)) {
			return bad('That training cell is not one the Sheet has.', key);
		}
		return {
			action: { action: 'setTraining', by, name, job, value, expected },
			key,
			value
		};
	}

	if (!id) return bad('That row is missing its date.', kind);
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
		if (!(SLOT_KEYS as readonly string[]).includes(slot)) {
			return bad('That job is not one the Schedule has.', key);
		}
		return {
			action: { action: 'setSlot', by, id, slot: slot as SlotKey, value, expected },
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
	const parsed = parseEdit(kind, form, by, extra);
	if ('error' in parsed) {
		return { ok: false, status: 400, key: parsed.key, value: parsed.value, message: parsed.error };
	}
	const { action, key, value } = parsed;
	// Hub first (AWAY_HUB): a coordinator's "Mark away" is kept in D1 before the Sheet hears of
	// it, and the row records what the Sheet said. Off, nothing here changes.
	let hubIds: number[] | null = null;
	if ((deps.hubAway ?? hubAway.on) && action.action === 'setAway') {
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
	const res = await callAction(deps.env, action, deps.fetcher);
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
	await audit(deps.db, by, `${action.action}:refused`, { key, value, reason: res.reason });
	return {
		ok: false,
		status: STATUS[res.reason] ?? 503,
		key,
		value,
		message:
			refusal(res.reason, current, res.message, kind) +
			(hubIds ? ' It is kept in the hub and listed on the Away check.' : ''),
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
	return runEdit('slot', form, by, deps);
}
