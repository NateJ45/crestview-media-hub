// "Make a new draft" and "Copy into the Schedule" on /admin/draft (contract 1.9). Each is one
// named, signed action that runs the Sheet's own fillDraftRota or applyDraftRota under its lock;
// nothing here writes D1 (the Sheet's "changed" ping and the queued pull bring the copy up to
// date). The copy only fills BLANK Schedule cells and re-checks away, the Roster and the same row
// in the Sheet, so it never replaces anyone.
import type { Action } from '#lib/rota-types.js';
import { audit } from './db.js';
import { callAction, type SheetEnv } from './sheet.js';

export interface DraftRunDeps {
	env: SheetEnv;
	db: D1Database;
	fetcher?: typeof fetch;
	refresh?: () => Promise<unknown>;
}

export type DraftRunOutcome =
	{ ok: true; message: string } | { ok: false; status: number; message: string };

/** The most weeks "Make a new draft" may cover (the script's SITE_DRAFT_MAX_WEEKS_). */
export const DRAFT_MAX_WEEKS = 80;

const STATUS: Record<string, number> = {
	invalid: 400,
	forbidden: 403,
	not_found: 404,
	locked: 409
};

function refusal(reason: string, message: string | undefined): string {
	switch (reason) {
		case 'invalid':
			return `The Sheet did not accept that: ${message ?? 'check the dates'}.`;
		case 'forbidden':
			return message?.includes('fixture')
				? 'No rota Sheet is connected here, so nothing can run.'
				: 'The rota Sheet says you cannot do this. Only coordinators named in Setup can.';
		case 'not_found':
			return 'The Sheet has no Draft Rota tab yet. Make a new draft first.';
		case 'unknown_action':
			return 'The rota Sheet’s script has not been updated for this yet, so nothing ran.';
		case 'locked':
			return 'The Sheet is busy with another change. Please try again in a moment.';
		default:
			// A long draft can outlast the connection; the Sheet still finishes and tells the hub.
			return 'No answer from the rota Sheet. If it was still working, the draft below updates by itself within a minute or two; otherwise try again.';
	}
}

async function run(
	deps: DraftRunDeps,
	by: string,
	action: Action,
	detail: Record<string, unknown>,
	done: string
): Promise<DraftRunOutcome> {
	const res = await callAction(deps.env, action, deps.fetcher);
	if (!res.ok) {
		await audit(deps.db, by, `${action.action}:refused`, { ...detail, reason: res.reason });
		return {
			ok: false,
			status: STATUS[res.reason] ?? 503,
			message: refusal(res.reason, res.message)
		};
	}
	await audit(deps.db, by, action.action, detail);
	try {
		await deps.refresh?.();
	} catch (e) {
		console.error('[draft] refresh after run failed', (e as Error).message);
	}
	return { ok: true, message: done };
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** weeks: blank = to the end of next year (the Sheet's default), else 1 to DRAFT_MAX_WEEKS. */
export async function runFillDraft(
	form: FormData,
	by: string,
	deps: DraftRunDeps
): Promise<DraftRunOutcome> {
	const raw = String(form.get('weeks') ?? '').trim();
	const weeks = raw === '' ? undefined : Number(raw);
	if (weeks !== undefined && !(Number.isInteger(weeks) && weeks >= 1 && weeks <= DRAFT_MAX_WEEKS)) {
		return {
			ok: false,
			status: 400,
			message: `Weeks ahead is a whole number from 1 to ${DRAFT_MAX_WEEKS}, or blank.`
		};
	}
	return run(
		deps,
		by,
		{ action: 'fillDraft', by, ...(weeks ? { weeks } : {}) },
		{ weeks: weeks ?? 'end of next year' },
		'The Sheet has made a new draft. It replaces the old one below; the Schedule is unchanged.'
	);
}

/** until: blank = the Sheet's own "Apply until" (N36), or the whole draft when that is blank. */
export async function runApplyDraft(
	form: FormData,
	by: string,
	deps: DraftRunDeps,
	today: string
): Promise<DraftRunOutcome> {
	const until = String(form.get('until') ?? '').trim();
	if (until && (!DAY.test(until) || until < today)) {
		return { ok: false, status: 400, message: 'Pick a date from today on, or leave it blank.' };
	}
	return run(
		deps,
		by,
		{ action: 'applyDraft', by, ...(until ? { until } : {}) },
		{ until: until || 'apply until in the Sheet' },
		'Copied into the Schedule: only empty jobs were filled, and nobody away or already on that service was put in. Each change is in the Change Log.'
	);
}
