// The Order tab's part (slice 2, docs/SERVICE-PAGE-PLAN.md section 6). Until it lands the part is
// null and the tab is not drawn.
import type { ServiceDay, ServiceViewer } from './context.js';

export async function orderPart(
	_db: D1Database,
	_viewer: ServiceViewer,
	_day: ServiceDay
): Promise<null> {
	return null;
}
