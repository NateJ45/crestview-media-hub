// The speed reporter (docs/PERFORMANCE.md "Measured on real devices"). Started once from the root
// layout; in one session out of four (SAMPLE_RATE, decided per browser tab session) it times:
//   - tap: a press on a link (beforeNavigate) to the new page drawn (two frames after afterNavigate);
//   - inp: the slowest press on each page to its next frame (Event Timing, interactionId), kept
//     when the page is left or hidden: the per-page Interaction to Next Paint;
//   - load: opening the hub to the first page drawn (performance.now() counts from the navigation).
// Each timing carries only the route pattern (`route.id`, never the address with ids), and a send
// adds the device class and the connection. Only signed-in pages are timed, never a public one.
// Timings wait in memory and go with sendBeacon when the page is hidden (or once SPEED_MAX_BATCH
// are waiting). Nothing names the person; the server keeps day counts only.
import {
	SPEED_MAX_BATCH,
	bucketOf,
	isTimedRoute,
	type SpeedBatch,
	type SpeedDevice,
	type SpeedMetric,
	type SpeedNet,
	type SpeedSample
} from './speed.js';

export const SAMPLE_RATE = 0.25;
const SAMPLE_KEY = 'cv:speed-sample';
export const VITALS_URL = '/vitals';

type Store = Pick<Storage, 'getItem' | 'setItem'>;

/** In this session or not: decided once, then kept, so a session is wholly in or wholly out. */
export function inSample(
	store: Store | null,
	rand: () => number = Math.random,
	rate = SAMPLE_RATE
): boolean {
	try {
		const had = store?.getItem(SAMPLE_KEY);
		if (had === '1' || had === '0') return had === '1';
	} catch {
		/* storage blocked: decide for this page only */
	}
	const yes = rand() < rate;
	try {
		store?.setItem(SAMPLE_KEY, yes ? '1' : '0');
	} catch {
		/* as above */
	}
	return yes;
}

/** A phone: a narrow window, or a touch screen narrower than a laptop. */
export function deviceClass(coarse: boolean, width: number): SpeedDevice {
	return width < 720 || (coarse && width < 1024) ? 'phone' : 'desktop';
}

/** The Network Information API's guess, where the browser has it. */
export function netOf(conn: { effectiveType?: unknown } | undefined | null): SpeedNet {
	const t = conn?.effectiveType;
	if (t === '4g' || t === '3g' || t === '2g') return t;
	if (t === 'slow-2g') return '2g';
	return 'unknown';
}

/** Timings waiting to go. `add` drops anything the server would refuse. */
export class SpeedQueue {
	samples: SpeedSample[] = [];
	add(r: string | null | undefined, m: SpeedMetric, v: number): boolean {
		if (!isTimedRoute(r) || bucketOf(v) < 0) return false;
		if (this.samples.length >= SPEED_MAX_BATCH) return false;
		this.samples.push({ r, m, v: Math.round(v) });
		return true;
	}
	get full(): boolean {
		return this.samples.length >= SPEED_MAX_BATCH;
	}
	take(): SpeedSample[] {
		const s = this.samples;
		this.samples = [];
		return s;
	}
}

/** sendBeacon a JSON blob; a keepalive fetch where the beacon is missing or refused. */
export function sendSpeed(batch: SpeedBatch): void {
	const body = JSON.stringify(batch);
	try {
		const blob = new Blob([body], { type: 'application/json' });
		if (navigator.sendBeacon?.(VITALS_URL, blob)) return;
	} catch {
		/* fall through to fetch */
	}
	fetch(VITALS_URL, {
		method: 'POST',
		keepalive: true,
		headers: { 'content-type': 'application/json' },
		body
	}).catch(() => {});
}

type Nav = {
	type: string;
	willUnload?: boolean;
	to: { route: { id: string | null } } | null;
};

export type VitalsHooks = {
	beforeNavigate: (fn: (nav: Nav) => void) => void;
	afterNavigate: (fn: (nav: Nav) => void) => void;
	/** Someone is signed in (the root layout's data); nothing is kept otherwise. */
	signedIn: () => boolean;
	send?: (batch: SpeedBatch) => void;
	store?: Store | null;
	rand?: () => number;
};

/** Two frames after the change: the new page has been painted. */
function drawn(fn: () => void): void {
	requestAnimationFrame(() => requestAnimationFrame(fn));
}

/** Start timing this session (or nothing, out of the sample). Call during the root layout's init. */
export function startVitals(hooks: VitalsHooks): void {
	if (typeof window === 'undefined') return;
	let store: Store | null = hooks.store ?? null;
	if (hooks.store === undefined) {
		try {
			store = sessionStorage;
		} catch {
			store = null;
		}
	}
	if (!inSample(store, hooks.rand)) return;
	const send = hooks.send ?? sendSpeed;
	const q = new SpeedQueue();
	let page: string | null = null;
	let worst = 0;
	let tapAt = -1;
	// When the page was last hidden: frames stop in a hidden tab, so a timing that spans one is
	// background time, not speed, and is dropped.
	let hiddenAt = document.visibilityState === 'hidden' ? 0 : -1;
	const seenSince = (t0: number) => hiddenAt < t0;

	const device = () =>
		deviceClass(matchMedia('(pointer: coarse)').matches, window.innerWidth || 1024);
	const flush = () => {
		closePage();
		const s = q.take();
		if (!s.length) return;
		const conn = (navigator as { connection?: { effectiveType?: unknown } }).connection;
		send({ d: device(), c: netOf(conn), s });
	};
	const keep = (r: string | null, m: SpeedMetric, v: number) => {
		if (!hooks.signedIn()) return;
		q.add(r, m, v);
		if (q.full) flush();
	};
	function closePage() {
		if (worst > 0) keep(page, 'inp', worst);
		worst = 0;
	}

	hooks.beforeNavigate((nav) => {
		tapAt = nav.willUnload || !nav.to?.route.id ? -1 : performance.now();
	});
	hooks.afterNavigate((nav) => {
		const id = nav.to?.route.id ?? null;
		if (nav.type === 'enter') {
			page = id;
			drawn(() => seenSince(0) && keep(id, 'load', performance.now()));
			return;
		}
		const t0 = tapAt;
		tapAt = -1;
		if (id !== page) {
			closePage();
			page = id;
		}
		if (t0 >= 0) drawn(() => seenSince(t0) && keep(id, 'tap', performance.now() - t0));
	});

	try {
		if (PerformanceObserver.supportedEntryTypes?.includes('event')) {
			new PerformanceObserver((list) => {
				for (const e of list.getEntries() as PerformanceEventTiming[])
					if (e.interactionId) worst = Math.max(worst, e.duration);
			}).observe({
				type: 'event',
				durationThreshold: 16,
				buffered: true
			} as PerformanceObserverInit);
		}
	} catch {
		/* no Event Timing (Safari before 18.2): taps and opens are still timed */
	}

	addEventListener('visibilitychange', () => {
		if (document.visibilityState !== 'hidden') return;
		hiddenAt = performance.now();
		flush();
	});
	addEventListener('pagehide', flush);
}
