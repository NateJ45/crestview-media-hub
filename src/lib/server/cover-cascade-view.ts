// What a coordinator sees of "Ask in turn" (cover-cascade.ts): per open slot, the latest
// cascade with everyone it asked. Read only. For `rota.read` pages only: a volunteer sees only
// their own ask (requests.ts `myRequests`), never who else was asked or who said no.
import type { CascadeStatus, CascadeView } from '#lib/cover-cascade.js';
import { isUnder18, minorKey } from '#lib/minors.js';
import { currentStep } from '#lib/cover-cascade.js';
import { minorsNow } from './minors.js';

interface CascadeRow {
	id: string;
	service_id: string;
	slot: string;
	started_by: string;
	started_at: string;
	status: string;
	outcome: string;
}

/** The latest cascade per slot on these rows, keyed `serviceId:slot`. Never throws. */
export async function cascadesFor(
	db: D1Database,
	serviceIds: string[]
): Promise<Map<string, CascadeView>> {
	const out = new Map<string, CascadeView>();
	if (!serviceIds.length) return out;
	try {
		const marks = serviceIds.map(() => '?').join(',');
		const [cs, steps] = await Promise.all([
			db
				.prepare(
					`SELECT id, service_id, slot, started_by, started_at, status, outcome
					 FROM cover_cascades WHERE service_id IN (${marks}) ORDER BY started_at`
				)
				.bind(...serviceIds)
				.all<CascadeRow>(),
			db
				.prepare(
					`SELECT cascade_id, asked, status, asked_at, expires_at FROM slot_requests
					 WHERE cascade_id IS NOT NULL AND service_id IN (${marks})
					 ORDER BY cascade_step`
				)
				.bind(...serviceIds)
				.all<{
					cascade_id: string;
					asked: string;
					status: string;
					asked_at: string;
					expires_at: string;
				}>()
		]);
		for (const c of cs.results) {
			const mine = steps.results
				.filter((s) => s.cascade_id === c.id)
				.map((s) => ({
					name: s.asked,
					status: s.status,
					askedAt: s.asked_at,
					expiresAt: s.expires_at
				}));
			const view: CascadeView = {
				id: c.id,
				status: c.status as CascadeStatus,
				startedBy: c.started_by,
				startedAt: c.started_at,
				steps: mine,
				waiting: false,
				outcome: c.outcome,
				supervise: false
			};
			view.waiting = view.status === 'running' && !currentStep(view);
			// Oldest first, so the latest one wins.
			out.set(`${c.service_id}:${c.slot}`, view);
		}
	} catch (e) {
		console.error('cascadesFor failed', (e as Error).name);
	}
	return out;
}

interface Supervisable {
	date: string;
	cascade?: CascadeView | null;
}

/**
 * Marks the cascades whose open ask is to someone under 18 that day, for the calm "Check
 * supervision" prompt. Call ONLY for a viewer with `minors.read`. The cascade skips nobody.
 */
export async function withSupervision<T extends Supervisable>(
	db: D1Database,
	slots: T[],
	today: string
): Promise<T[]> {
	if (!slots.some((s) => s.cascade && currentStep(s.cascade))) return slots;
	try {
		const minors = await minorsNow(db, today);
		if (!minors.size) return slots;
		return slots.map((s) => {
			const cur = s.cascade ? currentStep(s.cascade) : null;
			const m = cur ? minors.get(minorKey(cur.name)) : null;
			return m && isUnder18(m.turns18, s.date) && s.cascade
				? { ...s, cascade: { ...s.cascade, supervise: true } }
				: s;
		});
	} catch {
		return slots;
	}
}
