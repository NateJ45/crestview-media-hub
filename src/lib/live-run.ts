// Live Sunday mode: the shapes and the pure rules shared by the server and the screens (docs/REFERENCE.md
// "Live Sunday mode", docs/DESIGN.md "Live Sunday"). A coordinator calls the service, standby
// then go; every screen follows. No bindings; tested in live-run.spec.ts.
import type { ServiceOrder, OrderItem } from './content/order.js';
import type { JobTone, ServiceName } from './team.js';
import type { LiveOffer } from './booth.js';
import type { SystemLamp } from './console-systems.js';

/** The caller's phone says "I'm here" this often while it holds the call. */
export const HEARTBEAT_MS = 8_000;
/** No word from the caller for this long and followers see "Caller reconnecting". */
export const CALLER_AWAY_MS = 20_000;
/** Screens re-read the state this often while a run is live, in case a push was missed. */
export const POLL_MS = 8_000;
/** With no push socket open, a live run is read this often (once a second: a follower is about a second behind, and a long service without the sidecar never floods the server). */
export const FAST_POLL_MS = 1_000;
/** With nothing live, an open screen looks again this often on the day. */
export const IDLE_POLL_MS = 60_000;
/** Pre-flight opens this long before the service starts. */
export const PREFLIGHT_MINUTES = 120;
export const REPORT_MAX = 1000;
/** After End, a coordinator can take it back for this long (mirrors RESUME_MS on the server). */
export const RESUME_WINDOW_MS = 2 * 60_000;

export type RunState = 'not_started' | 'live' | 'ended';
export type EndReason = 'last' | 'ended' | 'stale';

export interface LiveItem extends OrderItem {
	/** 1-based, as the order page numbers it. */
	n: number;
	section: string;
}

export function runItems(order: ServiceOrder): LiveItem[] {
	let n = 0;
	return order.sections.flatMap((s) => s.items.map((i) => ({ ...i, n: ++n, section: s.title })));
}

export interface LiveRun {
	id: string;
	rev: number;
	date: string;
	/** A service's id, or `special`: then `serviceId` says which one and `name` is its name. */
	service: ServiceName;
	/** The rota row: two services on one date are two rows. */
	serviceId: string;
	/** A special service's own name; '' = the service's (`runName`). */
	name: string;
	state: 'live' | 'ended';
	order: ServiceOrder;
	/** 0-based. */
	current: number;
	standby: number | null;
	/** The caller's first name. */
	caller: string;
	callerAway: boolean;
	youAreCaller: boolean;
	startedAt: string;
	itemStartedAt: string;
	endedAt: string | null;
	endReason: EndReason | null;
}

export interface LiveFlag {
	id: string;
	/** First name. */
	first: string;
	/** "Sound", or '' for someone with no job on this service. */
	job: string;
	/** 0-based item that was on. */
	item: number;
	mine: boolean;
}

/** One job on the service being called, for the caller's strip: who holds it and whether their screen is on. */
export interface LiveStation {
	/** "Sound", "Camera"... */
	role: string;
	tone: JobTone;
	/** First name; '' while the job is still needed. */
	first: string;
	/** Their screen asked for the state in the last half minute (the caller's own always counts). */
	following: boolean;
}

export interface LiveState {
	/** The server's clock, so every screen counts from the same time. */
	now: string;
	run: LiveRun | null;
	/** Open "I have a problem" flags: all of them for a caller, else only your own. */
	flags: LiveFlag[];
	canCall: boolean;
	/** Your jobs on the run's service. */
	mine: JobTone[];
	/** The jobs on the service and who is following, for a caller only (else empty). */
	stations: LiveStation[];
	/**
	 * "Is the booth ready?" (#lib/booth.ts): one lamp per booth link that is switched on, for
	 * `booth.status`; null when none is on or the viewer may not see them.
	 */
	booth: SystemLamp[] | null;
	/** "Go to <item>?" from ProPresenter, for the caller only; never moves anything by itself. */
	offer: LiveOffer | null;
}

export const emptyLiveState = (canCall = false): LiveState => ({
	now: new Date(0).toISOString(),
	run: null,
	flags: [],
	canCall,
	mine: [],
	stations: [],
	booth: null,
	offer: null
});

/**
 * The item "Next" points at: the standby one, else the one after. `count` (one past the last
 * item) means the end of the service, which can be put on standby like anything else.
 */
export function nextIndex(current: number, standby: number | null, count: number): number {
	return standby ?? Math.min(current + 1, count);
}

export type Primary = { kind: 'standby' | 'go'; target: number };

/**
 * The big button. Two taps by default (Standby, then Go) so nothing advances by accident;
 * single tap goes at once. `picked` is a tile the caller tapped: it becomes the target, and in
 * two-tap mode a standby on something else is set again first.
 */
export function primaryAction(o: {
	current: number;
	standby: number | null;
	picked: number | null;
	count: number;
	single: boolean;
}): Primary {
	const { current, standby, picked, count, single } = o;
	const wanted =
		picked !== null && picked !== current && picked >= 0 && picked < count ? picked : null;
	const target = wanted ?? nextIndex(current, standby, count);
	return { kind: single || standby === target ? 'go' : 'standby', target };
}

/**
 * This press of the big button would end the service (a Go past the last item). The caller's
 * screen never sends it straight away: it opens the same confirm as "End service", whatever
 * "One-tap Go" says, so a single tap on the last item cannot finish the call for everyone.
 */
export function endsService(p: Primary, count: number): boolean {
	return p.kind === 'go' && p.target >= count;
}

/**
 * "Standby: Opening hymn", "Go: Opening hymn". On the last item the Go becomes the one place
 * the big button ends the service: "End service".
 */
export function primaryWords(
	p: Primary,
	titles: readonly string[]
): { verb: string; what: string } {
	const end = p.target >= titles.length;
	if (end)
		return { verb: p.kind === 'standby' ? 'Standby' : 'End service', what: 'End of service' };
	return { verb: p.kind === 'standby' ? 'Standby' : 'Go', what: titles[p.target] };
}

/** Your cue on an item: every job you hold, in order; null when none of them has one. */
export function cueFor(item: LiveItem | undefined, jobs: readonly JobTone[]): string | null {
	if (!item) return null;
	const cues = jobs.map((j) => item.cues[j]).filter((c): c is string => !!c);
	return cues.length ? [...new Set(cues)].join('. ') : null;
}

/** Whole seconds since `iso` by the server's clock (`offset` = server minus device, ms). */
export function secondsSince(iso: string | null, now: number, offset = 0): number {
	if (!iso) return 0;
	return Math.max(0, Math.floor((now + offset - Date.parse(iso)) / 1000));
}

export type BoardPhase = 'before' | 'preflight' | 'live' | 'done';

// ---------- The timeline afterwards ----------

export interface VisitLike {
	item: number;
	startedAt: string;
	leftAt: string | null;
}

export interface TimelineRow {
	/** Planned position, 1-based. */
	n: number;
	title: string;
	section: string;
	/** When it was first on; null when the service never reached it. */
	firstAt: string | null;
	/** Whole seconds on screen, all visits together. */
	seconds: number;
	visits: number;
	/** 1-based place in the order actually run (first visits), null when skipped. */
	ranAs: number | null;
}

/** The planned order against what happened. `until` closes a visit that is still open. */
export function timelineRows(
	items: readonly LiveItem[],
	visits: readonly VisitLike[],
	until: string
): TimelineRow[] {
	const ran: number[] = [];
	for (const v of visits) if (!ran.includes(v.item)) ran.push(v.item);
	return items.map((it, i) => {
		const mine = visits.filter((v) => v.item === i);
		const seconds = mine.reduce(
			(n, v) => n + (Date.parse(v.leftAt ?? until) - Date.parse(v.startedAt)) / 1000,
			0
		);
		return {
			n: i + 1,
			title: it.title,
			section: it.section,
			firstAt: mine[0]?.startedAt ?? null,
			seconds: Math.max(0, Math.round(seconds)),
			visits: mine.length,
			ranAs: ran.includes(i) ? ran.indexOf(i) + 1 : null
		};
	});
}

/** The item that was on at a moment (0-based), or null outside the run. */
export function itemAt(visits: readonly VisitLike[], at: string): number | null {
	let found: number | null = null;
	for (const v of visits) {
		if (v.startedAt <= at && (v.leftAt === null || at <= v.leftAt)) found = v.item;
	}
	return found;
}

// ---------- Pre-flight ----------

export interface StationCheck {
	here: boolean;
	ready: boolean;
	/** Checklist steps ticked, of how many (0 of 0 when the job has no checklist). */
	ticked: number;
	steps: number;
}

/**
 * The go or no-go line: "5 of 6 here, 4 ready, Camera not here yet". Never a block: the caller
 * can start anyway, and nothing is red.
 */
export function preflightSummary(
	stations: readonly { role: string; check: StationCheck | undefined }[]
): { go: boolean; words: string } {
	const total = stations.length;
	if (!total) return { go: false, words: 'No one is on this service yet' };
	const here = stations.filter((s) => s.check?.here).length;
	const ready = stations.filter((s) => s.check?.ready).length;
	if (ready === total) return { go: true, words: `All ${total} here and ready` };
	const away = stations.filter((s) => !s.check?.here).map((s) => s.role);
	const waiting = away.length
		? `, ${away.length > 2 ? `${away.length} stations` : away.join(' and ')} not here yet`
		: '';
	return { go: false, words: `${here} of ${total} here, ${ready} ready${waiting}` };
}
