// "Copy into the Schedule" on /admin/draft: one named action through callAction, which av-rota.ts
// answers from the hub's draft (`av_draft`): applyDraft fills BLANK Schedule cells through the
// same guarded writes as any slot save. The queued pull brings the mirror up to date. The copy re-checks away, the Roster and the same row,
// so it never replaces anyone.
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
				: 'The rota Sheet says you cannot do this. Only leaders named in Setup can.';
		case 'not_found':
			return 'There is no saved draft yet.';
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
	const res = await callAction(deps.env, action);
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

/** until: blank = the draft's own "Apply until", or the whole draft when that is blank. */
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
