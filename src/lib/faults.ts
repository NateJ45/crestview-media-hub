// Faults: the words, shapes and checks shared by the server and the pages. Pure, no bindings.
// A fault is a note in the hub only. It never goes to the Sheet and nobody is emailed.
import { serviceName } from './catalog.js';
import { CHURCH_TZ } from './service-status.js';
import { whenText } from './format.js';

export const FAULT_STATES = ['new', 'looking', 'fixed'] as const;
export type FaultState = (typeof FAULT_STATES)[number];

export const FAULT_STATE_WORDS: Record<FaultState, string> = {
	new: 'New',
	looking: 'Looking into it',
	fixed: 'Fixed'
};

export const FAULT_SERVICES = ['Traditional', 'Contemporary', ''] as const;
export type FaultService = (typeof FAULT_SERVICES)[number];

export const serviceChoiceWords: Record<FaultService, string> = {
	get Traditional() {
		return serviceName('Traditional');
	},
	get Contemporary() {
		return serviceName('Contemporary');
	},
	'': 'Another time'
};

/** A special service today is picked by name: the form's value is "special:<its name>". */
export const SPECIAL_CHOICE = 'special:';
export const FAULT_SPECIAL_MAX = 60;

export const FAULT_WHAT_MAX = 280;

export interface Fault {
	id: string;
	gearId: string | null;
	gearName: string | null;
	room: string;
	card: string;
	step: number | null;
	what: string;
	/** The church's wall-clock time, "2026-11-29T10:42". */
	happenedAt: string;
	service: FaultService;
	/** The special service's name, '' for any other time. */
	special: string;
	stopping: boolean;
	person: string;
	state: FaultState;
	createdAt: string;
	updatedAt: string;
	updatedBy: string;
	archivedAt: string | null;
}

export interface FaultInput {
	gearId?: string | null;
	card?: string;
	step?: number | null;
	what: string;
	happenedAt?: string;
	service?: string;
	/** "yes" or "no". */
	stopping: string;
}

export interface FaultClean {
	gearId: string | null;
	card: string;
	step: number | null;
	what: string;
	happenedAt: string;
	service: FaultService;
	special: string;
	stopping: boolean;
}

export type FaultProblems = Partial<Record<'what' | 'happenedAt' | 'service' | 'stopping', string>>;

/** Now on the church's clock, as a datetime-local value. */
export function churchLocal(now = new Date()): string {
	const parts = new Intl.DateTimeFormat('en-CA', {
		timeZone: CHURCH_TZ,
		year: 'numeric',
		month: '2-digit',
		day: '2-digit',
		hour: '2-digit',
		minute: '2-digit',
		hourCycle: 'h23'
	}).formatToParts(now);
	const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '00';
	return `${get('year')}-${get('month')}-${get('day')}T${get('hour')}:${get('minute')}`;
}

const LOCAL_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;
const DAY = 864e5;

export function cleanFaultInput(
	input: FaultInput,
	now = new Date()
): { ok: true; value: FaultClean } | { ok: false; problems: FaultProblems } {
	const problems: FaultProblems = {};
	const what = input.what.replace(/\s+/g, ' ').trim();
	if (!what) problems.what = 'Say what happened, in a few words.';
	else if (what.length > FAULT_WHAT_MAX)
		problems.what = 'Keep it shorter. A line or two is plenty.';

	const here = churchLocal(now);
	const happenedAt = (input.happenedAt ?? '').slice(0, 16) || here;
	const at = Date.parse(`${happenedAt}:00Z`);
	const gap = at - Date.parse(`${here}:00Z`);
	if (!LOCAL_RE.test(happenedAt) || Number.isNaN(at)) problems.happenedAt = 'Pick a day and time.';
	else if (gap > DAY) problems.happenedAt = 'That is in the future.';
	else if (gap < -60 * DAY) problems.happenedAt = 'That is more than two months ago.';

	const picked = input.service ?? '';
	const special = picked.startsWith(SPECIAL_CHOICE)
		? picked.slice(SPECIAL_CHOICE.length).replace(/\s+/g, ' ').trim().slice(0, FAULT_SPECIAL_MAX)
		: '';
	const service = (special ? '' : picked) as FaultService;
	if (!FAULT_SERVICES.includes(service)) problems.service = 'Pick a service.';
	if (input.stopping !== 'yes' && input.stopping !== 'no')
		problems.stopping = 'Say whether it is stopping you.';

	if (Object.keys(problems).length) return { ok: false, problems };
	const step = input.step ?? null;
	return {
		ok: true,
		value: {
			gearId: input.gearId || null,
			card: (input.card ?? '').slice(0, 80),
			step: step !== null && Number.isInteger(step) && step >= 1 && step <= 5 ? step : null,
			what,
			happenedAt,
			service,
			special,
			stopping: input.stopping === 'yes'
		}
	};
}

/** "Sun, Nov 29, 10:42 am" from the stored wall-clock time. */
export const faultWhen = whenText;

/** How many live faults each item has had, most first: repeat offenders stand out. */
export function faultCounts(faults: readonly Fault[]) {
	const by = new Map<string, { id: string; name: string; total: number; open: number }>();
	for (const f of faults) {
		if (!f.gearId || f.archivedAt) continue;
		const row = by.get(f.gearId) ?? { id: f.gearId, name: f.gearName ?? '', total: 0, open: 0 };
		row.total += 1;
		if (f.state !== 'fixed') row.open += 1;
		by.set(f.gearId, row);
	}
	return [...by.values()].sort((a, b) => b.total - a.total || a.name.localeCompare(b.name));
}

/** A repeat offender: three or more faults on one item. */
export const REPEAT_AT = 3;
