// The Notes and files tab's part (slice 4, docs/SERVICE-PAGE-PLAN.md section 6). Until it lands the
// part is null and the tab is not drawn.
import type { ServiceDay, ServiceViewer } from './context.js';

export async function filesPart(
	_db: D1Database,
	_viewer: ServiceViewer,
	_day: ServiceDay
): Promise<null> {
	return null;
}
