// What a leader sees added to the page (slice 6, docs/SERVICE-PAGE-PLAN.md section 5): Fill, the
// team menu, suggestions. Streamed, so the page never waits for it. Null until it lands.
import type { ServiceDay, ServiceViewer } from './context.js';

export async function leadPart(
	_db: D1Database,
	_viewer: ServiceViewer,
	_day: ServiceDay
): Promise<null> {
	return null;
}
