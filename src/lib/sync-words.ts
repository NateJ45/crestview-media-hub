// The rota sync in words (docs/REFERENCE.md "Rota sync"). Two different times, never mixed up: when the hub
// last CHECKED the Sheet successfully (pull_checks, every 5-minute pull), and when the Sheet's
// data last CHANGED (meta.syncedAt, only when something is different). Pure.
import { CHURCH_TZ, churchClock } from './service-status.js';

/** The pull runs every 5 minutes: half an hour without a good one is worth saying. */
export const STALE_MINUTES = 30;

export type SyncCheck =
	/** No copy of the Sheet at all. */
	| 'empty'
	/** A copy, but no check recorded yet (just after the upgrade, or fixture mode). */
	| 'unchecked'
	/** No successful check for STALE_MINUTES. */
	| 'stale'
	| 'ok';

export interface SyncTimes {
	checkedAt: string;
	changedAt: string;
}

export function syncCheck(t: SyncTimes, now: number): SyncCheck {
	if (!t.changedAt) return 'empty';
	const at = Date.parse(t.checkedAt);
	if (Number.isNaN(at)) return 'unchecked';
	return now - at > STALE_MINUTES * 60_000 ? 'stale' : 'ok';
}

/** "Nov 23" on the church clock, or "today" / "yesterday". */
function dayWords(at: number, now: number): string {
	const day = churchClock(new Date(at)).date;
	if (day === churchClock(new Date(now)).date) return 'today';
	if (day === churchClock(new Date(now - 864e5)).date) return 'yesterday';
	return new Date(at).toLocaleDateString('en-US', {
		month: 'short',
		day: 'numeric',
		timeZone: CHURCH_TZ
	});
}

function agoWords(at: number, now: number): string {
	const min = Math.round((now - at) / 60_000);
	if (min < 2) return 'just now';
	if (min < 60) return `${min} minutes ago`;
	const h = Math.round(min / 60);
	if (h < 24) return h === 1 ? 'an hour ago' : `${h} hours ago`;
	const d = Math.round(h / 24);
	return d === 1 ? 'a day ago' : `${d} days ago`;
}

/** "Checked 3 minutes ago. Sheet last changed Nov 23." */
export function syncWords(t: SyncTimes, now: number): string {
	const changed = Date.parse(t.changedAt);
	if (Number.isNaN(changed)) return 'The hub has no copy of the Sheet yet';
	const checked = Date.parse(t.checkedAt);
	const first = Number.isNaN(checked)
		? 'No check recorded yet'
		: `Checked ${agoWords(checked, now)}`;
	return `${first}. Sheet last changed ${dayWords(changed, now)}.`;
}
