// A viewer's "Stream not working?" tap lands on the booth's fault list (flow audit package 9,
// round 2 finding 12). One of three fixed lines, only while a service is on, no free text and
// nothing about who sent it. The caller has already passed the Turnstile check: nothing here
// runs, and nothing is written, before that.
import { FAULT_SERVICES, type FaultService } from '#lib/faults.js';
import { churchClock, serviceStatus } from '#lib/service-status.js';
import { inStreamWindow, STREAM_PROBLEMS } from '#lib/stream-problem.js';
import { reportFault } from './faults.js';
import { loadPublicSunday } from './public-sunday.js';
import { takeSelfLimit } from './self-limits.js';

/** Who the fault list names. Not a rota name. */
export const VIEWER = 'Viewer';
/** While the same complaint is still open, another tap within this long adds nothing. */
export const SAME_MINUTES = 20;

export type StreamReport = 'sent' | 'invalid' | 'closed' | 'limited';

export async function reportStreamProblem(
	db: D1Database,
	input: { choice: unknown; sender: string; now?: Date }
): Promise<StreamReport> {
	const now = input.now ?? new Date();
	const problem = STREAM_PROBLEMS.find((p) => p.id === input.choice);
	if (!problem) return 'invalid';
	const day = await loadPublicSunday(db, churchClock(now).date);
	if (!inStreamWindow(now, day)) return 'closed';
	if (!(await takeSelfLimit(db, 'stream', input.sender, churchClock(now).date))) return 'limited';

	const what = `From the Watch page: ${problem.line}.`;
	const open = await db
		.prepare(
			`SELECT 1 FROM faults WHERE person = ? AND what = ? AND state <> 'fixed'
			 AND archived_at IS NULL AND created_at > ?`
		)
		.bind(VIEWER, what, new Date(now.getTime() - SAME_MINUTES * 60_000).toISOString())
		.first();
	// The booth already has it.
	if (open) return 'sent';

	const name = serviceStatus(now, day).service?.name ?? '';
	const service = (FAULT_SERVICES as readonly string[]).includes(name)
		? (name as FaultService)
		: '';
	const done = await reportFault(db, VIEWER, { what, service, stopping: 'yes' }, { now });
	return done.ok ? 'sent' : 'limited';
}
