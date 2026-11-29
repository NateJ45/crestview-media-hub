// The console feel (docs/DESIGN.md "Console feel"): the pure maths behind the service clock in
// the top rail, the run-of-service timeline and the station panels on This Sunday. Everything
// is decided from the church clock and the service times (service-status.ts), never from the
// stream or a guess, so a lamp only lights for something that is true. No bindings, tested in
// console.spec.ts.
import { CHURCH_TZ, LIVE_MINUTES, serviceMinutes, type ServiceLike } from './service-status.js';

/** How long people stay to pack down after the live window ends. */
export const PACK_MINUTES = 30;
/** The first stretch after the call time is "Arrive": hellos, keys, lights on. */
export const ARRIVE_WINDOW = 10;

export type ClockPhase = 'off' | 'wait' | 'setup' | 'live' | 'pack' | 'done';

/** The clock's lamp: `next` is the green "Next" shape, `live` the red dot, `quiet` a grey ring. */
export type ClockLamp = 'next' | 'live' | 'quiet';

export interface RunClock {
	phase: ClockPhase;
	lamp: ClockLamp;
	/** One short word beside the lamp: "Call", "Set up", "Live", "Pack down", "Off air". */
	word: string;
	/** The readout beside it ("1:23:00", "12:04"), '' when the phase has no number. */
	readout: string;
	/** Screen reader words, to the minute so a talking reader is not chattering every second. */
	aria: string;
	/** How often the numbers change: every second under an hour, else every half minute. */
	tick: 'second' | 'minute';
	/** Whole days to the Sunday when it is not today (phase off), else 0. */
	days: number;
}

/** Minutes and seconds past midnight in the church's time zone, plus its date. */
export function churchSecondsOfDay(now: Date): { date: string; seconds: number } {
	const parts = new Intl.DateTimeFormat('en-CA', {
		timeZone: CHURCH_TZ,
		year: 'numeric',
		month: '2-digit',
		day: '2-digit',
		hour: '2-digit',
		minute: '2-digit',
		second: '2-digit',
		hourCycle: 'h23'
	}).formatToParts(now);
	const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '00';
	return {
		date: `${get('year')}-${get('month')}-${get('day')}`,
		seconds: Number(get('hour')) * 3600 + Number(get('minute')) * 60 + Number(get('second'))
	};
}

const dayDiff = (from: string, to: string) =>
	Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 864e5);

/** "12:04", "1:02:04": the readout numeral for a count of seconds (never negative). */
export function readoutTime(totalSeconds: number): string {
	const s = Math.max(0, Math.floor(totalSeconds));
	const h = Math.floor(s / 3600);
	const m = Math.floor((s % 3600) / 60);
	const sec = s % 60;
	const two = (n: number) => String(n).padStart(2, '0');
	return h > 0 ? `${h}:${two(m)}:${two(sec)}` : `${m}:${two(sec)}`;
}

/** "1h 05m": a long countdown, to the minute. */
export function hoursMinutes(totalSeconds: number): string {
	const m = Math.floor(Math.max(0, totalSeconds) / 60);
	return `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m`;
}

/** "1 h 5 min", "12 min", "under a minute": the same count in words, to the minute. */
export function minutesInWords(totalSeconds: number): string {
	const m = Math.floor(Math.max(0, totalSeconds) / 60);
	if (m < 1) return 'under a minute';
	const h = Math.floor(m / 60);
	const r = m % 60;
	if (h === 0) return `${m} min`;
	return r ? `${h} h ${r} min` : `${h} h`;
}

/** The service a person is on (their time), else the first of the day. */
export function focusService<S extends ServiceLike>(services: readonly S[], time?: string | null) {
	const sorted = [...services].sort((a, b) => serviceMinutes(a.time) - serviceMinutes(b.time));
	return (time && sorted.find((s) => serviceMinutes(s.time) === serviceMinutes(time))) || sorted[0];
}

export interface RunInput {
	isoDate: string;
	/** The focus service's start, the Sheet's 12-hour clock ("11:00"). */
	time: string;
	/** Minutes before the start that this person (or the first job) is called. */
	arrive: number;
}

/** Where `now` is in one service's run on its day. */
export function runClock(now: Date, run: RunInput | null): RunClock {
	if (!run) {
		return {
			phase: 'off',
			lamp: 'quiet',
			word: 'Off air',
			readout: '',
			aria: 'No service today',
			tick: 'minute',
			days: 0
		};
	}
	const c = churchSecondsOfDay(now);
	const days = dayDiff(c.date, run.isoDate);
	if (days !== 0) {
		return {
			phase: days > 0 ? 'off' : 'done',
			lamp: 'quiet',
			word: 'Off air',
			readout: '',
			aria: 'Off air',
			tick: 'minute',
			days: Math.max(days, 0)
		};
	}
	const start = serviceMinutes(run.time) * 60;
	const call = start - run.arrive * 60;
	const liveEnd = start + LIVE_MINUTES * 60;
	const packEnd = liveEnd + PACK_MINUTES * 60;
	const t = c.seconds;
	if (t < call) {
		const left = call - t;
		return {
			phase: 'wait',
			lamp: 'next',
			word: 'Call',
			readout: left >= 3600 ? hoursMinutes(left) : readoutTime(left),
			aria: `Call time in ${minutesInWords(left)}`,
			tick: left >= 3600 ? 'minute' : 'second',
			days: 0
		};
	}
	if (t < start) {
		const left = start - t;
		return {
			phase: 'setup',
			lamp: 'next',
			word: 'Live in',
			readout: readoutTime(left),
			aria: `Set up. Live in ${minutesInWords(left)}`,
			tick: 'second',
			days: 0
		};
	}
	if (t < liveEnd) {
		const since = t - start;
		return {
			phase: 'live',
			lamp: 'live',
			word: 'Live',
			readout: readoutTime(since),
			aria: `Live, ${minutesInWords(since)} in`,
			tick: 'second',
			days: 0
		};
	}
	if (t < packEnd) {
		return {
			phase: 'pack',
			lamp: 'quiet',
			word: 'Pack down',
			readout: '',
			aria: 'Pack down',
			tick: 'minute',
			days: 0
		};
	}
	return {
		phase: 'done',
		lamp: 'quiet',
		word: 'Off air',
		readout: '',
		aria: 'Off air',
		tick: 'minute',
		days: 0
	};
}

// ---------- The run-of-service timeline ----------

export type StageKey = 'arrive' | 'setup' | 'live' | 'pack';

export interface Stage {
	key: StageKey;
	label: string;
	/** Seconds past midnight, church time. */
	from: number;
	to: number;
	/** The clock time the stage starts, "10:00" (Sheet style, no am or pm). */
	at: string;
}

export interface Timeline {
	stages: Stage[];
	/** The stage `now` is in, or null before the call or after the pack down (or another day). */
	current: StageKey | null;
	/** 0 to 1 across the whole run; null when it is not the service day or outside the run. */
	position: number | null;
	/** 'before' and 'after' only on the day itself, '' otherwise. */
	side: 'before' | 'after' | 'in' | '';
}

const hhmm = (seconds: number) => {
	const m = Math.round(seconds / 60);
	const h24 = Math.floor(m / 60) % 24;
	const h = h24 % 12 === 0 ? 12 : h24 % 12;
	return `${h}:${String(m % 60).padStart(2, '0')}`;
};

/** The four stages of a service for one call time, and where `now` is across them. */
export function timeline(now: Date, run: RunInput): Timeline {
	const start = serviceMinutes(run.time) * 60;
	const call = start - run.arrive * 60;
	const arriveEnd = Math.min(start, call + ARRIVE_WINDOW * 60);
	const liveEnd = start + LIVE_MINUTES * 60;
	const packEnd = liveEnd + PACK_MINUTES * 60;
	const stages: Stage[] = [
		{ key: 'arrive', label: 'Arrive', from: call, to: arriveEnd, at: hhmm(call) },
		{ key: 'setup', label: 'Set up', from: arriveEnd, to: start, at: hhmm(arriveEnd) },
		{ key: 'live', label: 'Live', from: start, to: liveEnd, at: hhmm(start) },
		{ key: 'pack', label: 'Pack down', from: liveEnd, to: packEnd, at: hhmm(liveEnd) }
	];
	const c = churchSecondsOfDay(now);
	if (dayDiff(c.date, run.isoDate) !== 0) {
		return { stages, current: null, position: null, side: '' };
	}
	const t = c.seconds;
	if (t < call) return { stages, current: null, position: 0, side: 'before' };
	if (t >= packEnd) return { stages, current: null, position: 1, side: 'after' };
	const current = stages.find((s) => t >= s.from && t < s.to)?.key ?? null;
	return { stages, current, position: (t - call) / (packEnd - call), side: 'in' };
}

/** Each stage's share of the bar, as fractions that add up to 1. */
export function stageWidths(stages: readonly Stage[]): number[] {
	const total = stages.reduce((n, s) => n + (s.to - s.from), 0);
	return stages.map((s) => (total > 0 ? (s.to - s.from) / total : 1 / stages.length));
}

// ---------- Stations ----------

export type StationState = 'needed' | 'confirmed' | 'notyet';

/**
 * One station's lamp: someone is needed, they said "I'll be there", or not yet. "Not yet" is a
 * calm neutral state, never red: a blank answer is not a no.
 */
export function stationState(m: { needed: boolean; confirmed: boolean }): StationState {
	return m.needed ? 'needed' : m.confirmed ? 'confirmed' : 'notyet';
}

export const STATION_WORDS: Record<StationState, string> = {
	needed: 'Needed',
	confirmed: 'Confirmed',
	notyet: 'Not yet'
};

/** "3 of 4 confirmed" for one service's stations; stations nobody holds are not counted as people. */
export function stationSummary(members: readonly { needed: boolean; confirmed: boolean }[]): {
	confirmed: number;
	filled: number;
	needed: number;
	words: string;
} {
	const filled = members.filter((m) => !m.needed).length;
	const confirmed = members.filter((m) => !m.needed && m.confirmed).length;
	const needed = members.length - filled;
	const words =
		filled === 0
			? 'No one yet'
			: needed
				? `${filled} of ${members.length} filled`
				: `${confirmed} of ${filled} confirmed`;
	return { confirmed, filled, needed, words };
}

/** Which stations changed between two loads (by key), for the one-off "lit" flash. */
export function changedStations(
	before: ReadonlyMap<string, StationState>,
	after: ReadonlyMap<string, StationState>
): string[] {
	const out: string[] = [];
	for (const [k, v] of after) {
		const was = before.get(k);
		if (was !== undefined && was !== v) out.push(k);
	}
	return out;
}

// ---------- Rank on a job path ----------

export type RankStage = 'shadowing' | 'training' | 'trained';

export const RANK_STAGES: { key: RankStage; label: string }[] = [
	{ key: 'shadowing', label: 'Shadowing' },
	{ key: 'training', label: 'Training' },
	{ key: 'trained', label: 'Trained' }
];

/**
 * Where a person is on a job path, in the Training tab's own words (a coordinator's sign-off
 * moves it, only up): Trained is the top, Training the middle, and anything else (not yet
 * trained, or blank) is Shadowing, watching and reading first. Own level only, never compared.
 */
export function pathRank(level: string | null | undefined): { stage: RankStage; index: number } {
	if (level === 'Trained') return { stage: 'trained', index: 2 };
	if (level === 'Training') return { stage: 'training', index: 1 };
	return { stage: 'shadowing', index: 0 };
}

// ---------- Counting up ----------

/** The number shown `t` (0 to 1) of the way through a count-up: eased out, whole numbers. */
export function countAt(target: number, t: number): number {
	const k = Math.max(0, Math.min(1, t));
	return Math.round(target * (1 - (1 - k) ** 3));
}

/** The call time for a run, Sheet style ("10:00"). */
export function callTime(run: Pick<RunInput, 'time' | 'arrive'>): string {
	return hhmm(serviceMinutes(run.time) * 60 - run.arrive * 60);
}
