// Plain words for what happened, for the History table under every editor and for the Schedule
// changes log (docs/DESIGN.md "Logs and history"). Pure. A row reads as one sentence with the
// verb quiet and the thing named: "Sam published Home page", "Jordan put Sam on Camera, Sun 14
// Dec (was nobody)". Only FIRST names ever appear (the audit log keeps no full name or email, and
// the sentence never adds one), and an address or a hub marker like "(app)" is never shown as a
// person.

/** What each revision action is called, past tense, lower case: the default for `HistoryTable`. */
export const ACTION_VERBS: Record<string, string> = {
	create: 'started',
	save: 'saved',
	publish: 'published',
	restore: 'brought back an older version',
	archive: 'archived',
	unarchive: 'brought back',
	unpublish: 'took down',
	schedule: 'scheduled',
	unschedule: 'cancelled the schedule for',
	rename: 'renamed',
	move: 'moved'
};

/** The first name of whoever acted; "Someone" for an address, "The hub" for the hub's own writes. */
export function whoWords(raw: string | null | undefined): string {
	const t = (raw ?? '').trim();
	if (!t) return 'Someone';
	if (t.includes('@')) return 'Someone';
	if (/^\(?(app|hub|import|script)\)?$/i.test(t)) return 'The hub';
	const first = t.split(/\s+/)[0].replace(/[()]/g, '');
	return first || 'Someone';
}

const lower = (w: string) => w.charAt(0).toLowerCase() + w.slice(1);

/**
 * "Sam published Home page". `words` is the page's own wording for an action ("Went live"),
 * which wins over the default; an unknown action reads as "made a change" rather than a code word.
 * A verb ending in "version" takes "of": "brought back an older version of Home page".
 */
export function historySentence(
	r: { action: string; editedBy: string },
	opts: { words?: Record<string, string>; thing?: string } = {}
): string {
	const own = opts.words?.[r.action];
	const verb = own ? lower(own) : (ACTION_VERBS[r.action] ?? 'made a change');
	const thing = opts.thing?.trim();
	const join = / version$/.test(verb) ? ' of ' : ' ';
	return `${whoWords(r.editedBy)} ${verb}${thing ? join + thing : ''}`;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** "2026-12-14" as "Sun, Dec 13"; anything else is returned as it came. */
export function sundayWords(raw: string): string {
	const m = /^(\d{4})-(\d{2})-(\d{2})/.exec((raw ?? '').trim());
	if (!m) return (raw ?? '').trim();
	const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
	return `${DAYS[d.getUTCDay()]}, ${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}`;
}

const NOBODY = /^(|-|none|nobody|\(?blank\)?|\(?empty\)?)$/i;

/**
 * One sentence for a row of the Sheet's Schedule changes log (fields `date`, `job`, `was`, `now`,
 * `by`): "Jordan put Sam on Camera, Sun 13 Dec (was nobody)". First names only, also for the
 * people moved. A row with no job reads as a plain "made a change".
 */
export function changeSentence(r: Record<string, string | undefined>): string {
	const by = whoWords(r.by);
	const job = (r.job ?? '').trim();
	const day = r.date ? sundayWords(r.date) : '';
	const was = (r.was ?? '').trim();
	const now = (r.now ?? '').trim();
	const wasName = NOBODY.test(was) ? '' : whoWords(was);
	const nowName = NOBODY.test(now) ? '' : whoWords(now);
	const where = `${job ? ` ${job}` : ''}${day ? `, ${day}` : ''}`;
	if (!job && !day) return `${by} made a change`;
	if (nowName && !wasName) return `${by} put ${nowName} on${where} (was nobody)`;
	if (nowName && wasName)
		return nowName === wasName
			? `${by} kept ${nowName} on${where}`
			: `${by} put ${nowName} on${where} (was ${wasName})`;
	if (wasName) return `${by} took ${wasName} off${where}`;
	return `${by} cleared${where}`;
}

/** The grey line under the logs: what is deliberately not here. */
export const LOGS_NOT_HERE = 'The hub never keeps phone numbers.';

export type SystemWord = 'Up to date' | 'Checking' | 'Late';
export interface SystemChip {
	key: 'rota' | 'backup';
	label: string;
	word: SystemWord;
	/** The sentence beside the chip. */
	words: string;
	/** Amber at most, never red. */
	tone: 'ok' | 'warn' | 'neutral';
}

function ago(at: number, now: number): string {
	const min = Math.max(0, Math.round((now - at) / 60_000));
	if (min < 2) return 'just now';
	if (min < 60) return `${min} minutes ago`;
	const h = Math.round(min / 60);
	if (h < 24) return h === 1 ? 'an hour ago' : `${h} hours ago`;
	const d = Math.round(h / 24);
	return d === 1 ? 'a day ago' : `${d} days ago`;
}

/**
 * The "System" strip at the top of Logs: the rota check and the daily backup, from the two reads
 * Today's strip already uses (`syncCheck` and `backupStatus`). Display only.
 */
export function systemChips(input: {
	sync: 'ok' | 'stale' | 'unchecked' | 'empty';
	checkedAt: string;
	backup: { state: 'ok' | 'failed' | 'late' | 'none'; lastOk: string | null };
	now: number;
}): SystemChip[] {
	const { sync, checkedAt, backup, now } = input;
	const checked = Date.parse(checkedAt);
	const rota: SystemChip =
		sync === 'ok' && !Number.isNaN(checked)
			? {
					key: 'rota',
					label: 'Five-minute jobs',
					word: 'Up to date',
					words: `Last ran ${ago(checked, now)}`,
					tone: 'ok'
				}
			: sync === 'stale' && !Number.isNaN(checked)
				? {
						key: 'rota',
						label: 'Five-minute jobs',
						word: 'Late',
						words: `Last ran ${ago(checked, now)}`,
						tone: 'warn'
					}
				: {
						key: 'rota',
						label: 'Five-minute jobs',
						word: 'Checking',
						words: 'Not run yet',
						tone: 'neutral'
					};
	const last = backup.lastOk ? `Last backup ${ago(Date.parse(backup.lastOk), now)}` : '';
	const saved: SystemChip =
		backup.state === 'ok'
			? { key: 'backup', label: 'Backup', word: 'Up to date', words: last, tone: 'ok' }
			: backup.state === 'late'
				? { key: 'backup', label: 'Backup', word: 'Late', words: last, tone: 'warn' }
				: backup.state === 'failed'
					? {
							key: 'backup',
							label: 'Backup',
							word: 'Late',
							words: last ? `The last try did not finish. ${last}` : 'The last try did not finish',
							tone: 'warn'
						}
					: {
							key: 'backup',
							label: 'Backup',
							word: 'Checking',
							words: 'No backup yet',
							tone: 'neutral'
						};
	return [rota, saved];
}
