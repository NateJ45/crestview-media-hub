import { scheduleWeek } from '#lib/schedule-link.js';
// The coordinators' "systems" strip on Today (docs/DESIGN.md "Console feel"): lamps made
// from numbers the page already loads. Pure, tested in console-systems.spec.ts.

export type SystemTone = 'ok' | 'warn' | 'quiet';

export interface SystemLamp {
	/** The booth lamps (#lib/booth.ts) are obs, pp and x32. */
	key: 'sync' | 'cover' | 'confirm' | 'backup' | 'obs' | 'pp' | 'x32';
	/** The icon and hue from semantics.ts; absent = `lamp-<key>`. */
	sem?: string;
	label: string;
	tone: SystemTone;
	/** The number beside the lamp ("4/6", "Up to date"), drawn as a readout. */
	readout: string;
	/** One line under it. */
	words: string;
	/** A segmented gauge for the counts that have one. */
	gauge: { value: number; max: number } | null;
	href: string | null;
}

/** "today 3:10 am", "yesterday 3:10 am" or "Nov 21, 3:10 am", on the church's clock. */
export function backupWhen(iso: string, now: Date): string {
	const zone = 'America/New_York';
	const day = (d: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: zone }).format(d);
	const at = new Date(iso);
	const time = new Intl.DateTimeFormat('en-US', {
		timeZone: zone,
		hour: 'numeric',
		minute: '2-digit'
	})
		.format(at)
		.replace(/\s?([AP])M$/, (_, x: string) => ` ${x.toLowerCase()}m`);
	if (day(at) === day(now)) return `today ${time}`;
	if (day(at) === day(new Date(now.getTime() - 86_400_000))) return `yesterday ${time}`;
	const date = new Intl.DateTimeFormat('en-US', {
		timeZone: zone,
		month: 'short',
		day: 'numeric'
	}).format(at);
	return `${date}, ${time}`;
}

function backupLamp(b: BackupInput, now: Date): SystemLamp {
	const last = b.lastOk ? backupWhen(b.lastOk, now) : '';
	const gone = b.gone === 1 ? '1 file missing' : `${b.gone} files missing`;
	const bad = b.state === 'failed' || b.state === 'late';
	return {
		key: 'backup',
		label: 'Backup',
		tone: bad || b.gone > 0 ? 'warn' : b.state === 'ok' ? 'ok' : 'quiet',
		readout:
			b.state === 'failed'
				? 'Failed'
				: b.state === 'late'
					? 'Overdue'
					: b.state === 'none'
						? 'None yet'
						: b.gone > 0
							? 'Check'
							: 'Saved',
		words:
			b.state === 'failed'
				? `Backup failed${last ? `. Last good: ${last}` : ''}`
				: b.state === 'none'
					? 'The first one runs after 03:00'
					: `Last backup: ${last}${b.gone > 0 ? `, ${gone}` : ''}`,
		gauge: null,
		href: null
	};
}

interface BackupInput {
	state: 'ok' | 'failed' | 'late' | 'none';
	lastOk: string | null;
	gone: number;
}

/**
 * Up to four lamps: the rota copy (sync), the next Sunday's coverage, who has said "I'll be there"
 * and, when given, the daily backup.
 * Amber means "worth a look", never red; "Not yet" confirmations are neutral. Every lamp has its
 * words, so none relies on colour.
 */
export function systemLamps(input: {
	sync: 'ok' | 'offline' | 'empty' | 'stale' | 'unchecked';
	/** syncWords(): when the rota last changed. */
	syncedWords: string;
	/** The next service day's cover (sunday-cover.ts): its words are the lamp's words. */
	next: {
		date: string;
		needed: number;
		filled: number;
		open: number;
		words?: string;
		teams?: string;
	} | null;
	day: string;
	confirm: { confirmed: number; notYet: number; cant: number } | null;
	backup?: BackupInput;
	now?: Date;
}): SystemLamp[] {
	const out: SystemLamp[] = [];
	// The rota (flow audit 2026-12-11): there is no Sheet sync any more, and every rota write
	// rebuilds what screens read in its own request, so a late five-minute check does not make the
	// rota out of date (Logs, System shows that check). What is left to say: is there a rota, does
	// this screen get changes as they happen, and when did the rota last change.
	out.push({
		key: 'sync',
		label: 'Rota',
		tone: input.sync === 'offline' ? 'warn' : input.sync === 'empty' ? 'quiet' : 'ok',
		readout:
			input.sync === 'offline' ? 'Offline' : input.sync === 'empty' ? 'No rota' : 'Up to date',
		words:
			input.sync === 'empty'
				? 'The hub has no rota yet'
				: input.sync === 'offline'
					? 'This screen is not getting changes as they happen right now'
					: input.syncedWords || 'Changes show here at once',
		gauge: null,
		href: null
	});
	const n = input.next;
	out.push({
		key: 'cover',
		label: n
			? `Coverage, ${input.day}${n.teams && n.teams !== 'AV' ? `, ${n.teams}` : ''}`
			: 'Coverage',
		tone: !n ? 'quiet' : n.open > 0 ? 'warn' : 'ok',
		readout: n ? `${n.filled}/${n.needed}` : 'None',
		words: !n
			? 'No service day coming up'
			: n.words
				? n.words.charAt(0).toUpperCase() + n.words.slice(1)
				: n.open > 0
					? `${n.open} open`
					: 'Every job filled',
		gauge: n && n.needed > 0 ? { value: n.filled, max: n.needed } : null,
		href: n ? scheduleWeek(n.date) : null
	});
	const c = input.confirm;
	const total = c ? c.confirmed + c.notYet : 0;
	out.push({
		key: 'confirm',
		label: 'Confirmations',
		tone: !c || total === 0 ? 'quiet' : c.cant > 0 ? 'warn' : c.notYet === 0 ? 'ok' : 'quiet',
		readout: c && total > 0 ? `${c.confirmed}/${total}` : 'None',
		words:
			!c || total === 0
				? 'Nobody has a job that day yet'
				: [
						c.notYet ? `${c.notYet} not yet` : 'Everyone has answered',
						c.cant ? `${c.cant} can't make it` : ''
					]
						.filter(Boolean)
						.join(', '),
		gauge: c && total > 0 ? { value: c.confirmed, max: total } : null,
		href: '#conf'
	});
	if (input.backup) out.push(backupLamp(input.backup, input.now ?? new Date()));
	return out;
}
