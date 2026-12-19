// The worship files as a list, for the places that show more than one date (step 11):
//  - Church overview, read only, for people with `worship.read` who do not manage the files (the
//    35-day list /admin/worship used to be);
//  - Switches, for a manager: the files that sit on a date with no service, so a file filed under
//    the wrong date can always be found and moved;
//  - the service page's Files, which shapes one file with `listFileOf`.
// Reads only. The writes are `worship-file-actions.ts`.
import { targetsOf, type OrderTarget } from '#lib/order-targets.js';
import { byDayThenService } from '#lib/service-sort.js';
import { readWords, type ListFile } from '#lib/worship-files.js';
import type { FileTarget } from '#lib/worship.js';
import { addDays, servicesInRange, todayIso } from './db.js';
import { docsSince, fileOf, fileTargets, type WorshipDoc } from './worship-docs.js';
import { loadOrderAlerts } from './worship-watch.js';

/** How far back the list reaches: the five weeks /admin/worship always showed. */
export const LIST_DAYS_BACK = 35;

/** One file shaped for a leader's list. `titleOf` names a special or added service by its key. */
export function listFileOf(
	d: WorshipDoc,
	titleOf: (key: string) => string,
	alertIds: ReadonlySet<string>
): ListFile {
	return {
		...fileOf(d),
		sunday: d.sunday,
		serviceTitle: d.target ? titleOf(d.target) : '',
		read: readWords(d.parsed),
		words: !!d.text,
		checkedBy: d.checkedBy,
		alert: alertIds.has(d.id),
		updatedAt: d.updatedAt,
		updatedBy: d.updatedBy
	};
}

/** Newest date first, and within a date the earliest service first (as the old list read). */
export function newestFirst(files: ListFile[]): ListFile[] {
	const dates = [...new Set(files.map((f) => f.sunday))].sort().reverse();
	return dates.flatMap((date) =>
		byDayThenService(
			files.filter((f) => f.sunday === date),
			(f) => ({ date, service: f.service })
		)
	);
}

export interface WorshipList {
	/** Every file from five weeks back on, archived ones too, newest date first. */
	files: ListFile[];
	/** The special and added services a file can be given to (managers; else empty). */
	targets: FileTarget[];
	/** Files on a date that has no service row (managers; else empty). */
	noService: ListFile[];
}

/**
 * The list. `manage` adds the services to move a file to, the early warning's "Looks right", and
 * the files that sit on a date with no service. The reads start together.
 */
export async function loadWorshipList(
	db: D1Database,
	manage: boolean,
	now = new Date()
): Promise<WorshipList> {
	const today = todayIso(now);
	const from = addDays(today, -LIST_DAYS_BACK);
	const [docs, alerts, rows] = await Promise.all([
		docsSince(db, from),
		manage ? loadOrderAlerts(db, now) : [],
		manage ? servicesInRange(db, from, addDays(today, 366)) : []
	]);
	const targets: OrderTarget[] = targetsOf(rows);
	const fileTargetsAll = manage ? fileTargets(targets) : [];
	const alertIds = new Set(alerts.flatMap((a) => (a.docId ? [a.docId] : [])));
	const titleOf = (key: string) =>
		fileTargetsAll.find((s) => s.key === key)?.title ?? 'A special service';
	const files = newestFirst(docs.map((d) => listFileOf(d, titleOf, alertIds)));
	const dates = new Set(rows.map((r) => r.date.slice(0, 10)));
	return {
		files,
		targets: fileTargetsAll,
		noService: manage ? files.filter((f) => !dates.has(f.sunday)) : []
	};
}
