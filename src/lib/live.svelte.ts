// Live rota updates in the browser. Connects to the realtime Worker's room and, when the
// rota changes, re-runs every load that called depends('rota:data').
//
//   const live = new LiveRota({ version: data.version, url: data.realtimeUrl });
//   onMount(() => live.start());   // start() returns the stop function
//
// Reconnects with capped, jittered backoff, sends a heartbeat so dead sockets are
// noticed, and reconnects at once when the phone comes back to the tab.

import { browser } from '$app/env';
import { invalidate } from '$app/navigation';

export const ROTA_DEP = 'rota:data';
export const REALTIME_URL = 'wss://crestview-hub-realtime.nathanjnixon86.workers.dev/ws';

export type LiveStatus = 'idle' | 'connecting' | 'live' | 'offline';

const HEARTBEAT_MS = 30_000;
const MAX_BACKOFF_MS = 30_000;

/** Delay before reconnect attempt n (0-based): 1s, 2s, 4s ... capped at 30s, plus up to 20% jitter. */
export function backoffMs(attempt: number, random = Math.random): number {
	const base = Math.min(MAX_BACKOFF_MS, 1000 * 2 ** attempt);
	return Math.round(base * (1 + 0.2 * random()));
}

export class LiveRota {
	status = $state<LiveStatus>('idle');
	/** The rota version on screen. */
	version = $state<string | null>(null);

	/** Live Sunday mode listens here: a "live" push, and every (re)connect. */
	#liveListeners = new Set<() => void>();

	#url: string | null;
	#ws: WebSocket | null = null;
	#attempt = 0;
	#retry: ReturnType<typeof setTimeout> | undefined;
	#beat: ReturnType<typeof setInterval> | undefined;
	#stopped = true;
	#refresh: () => Promise<void>;

	constructor(opts: { version?: string | null; url?: string; refresh?: () => Promise<void> } = {}) {
		this.version = opts.version ?? null;
		this.#url = opts.url || null;
		this.#refresh = opts.refresh ?? (() => invalidate(ROTA_DEP));
	}

	/** Called on every live-run push and every (re)connect. Returns the unsubscribe. */
	onLive = (fn: () => void): (() => void) => {
		this.#liveListeners.add(fn);
		return () => this.#liveListeners.delete(fn);
	};

	#emitLive() {
		for (const fn of this.#liveListeners) fn();
	}

	start = (): (() => void) => {
		// No address (REALTIME_URL unset): stay idle, the pages just do not update live.
		if (!browser || !this.#stopped || !this.#url) return this.stop;
		this.#stopped = false;
		document.addEventListener('visibilitychange', this.#onVisible);
		window.addEventListener('online', this.#onVisible);
		this.#connect();
		return this.stop;
	};

	stop = (): void => {
		this.#stopped = true;
		clearTimeout(this.#retry);
		clearInterval(this.#beat);
		if (browser) {
			document.removeEventListener('visibilitychange', this.#onVisible);
			window.removeEventListener('online', this.#onVisible);
		}
		this.#ws?.close(1000, 'bye');
		this.#ws = null;
		this.status = 'idle';
	};

	#connect() {
		if (this.#stopped || !this.#url) return;
		clearTimeout(this.#retry);
		this.status = 'connecting';
		let ws: WebSocket;
		try {
			ws = new WebSocket(this.#url);
		} catch {
			this.#scheduleRetry();
			return;
		}
		this.#ws = ws;
		ws.onopen = () => {
			this.#attempt = 0;
			this.status = 'live';
			clearInterval(this.#beat);
			this.#beat = setInterval(() => {
				if (ws.readyState === WebSocket.OPEN) ws.send('ping');
			}, HEARTBEAT_MS);
		};
		ws.onmessage = (e) => this.#onMessage(String(e.data));
		ws.onclose = () => {
			if (this.#ws !== ws) return;
			clearInterval(this.#beat);
			this.#ws = null;
			this.#scheduleRetry();
		};
		ws.onerror = () => ws.close();
	}

	#scheduleRetry() {
		if (this.#stopped) return;
		this.status = 'offline';
		this.#retry = setTimeout(() => this.#connect(), backoffMs(this.#attempt++));
	}

	#onMessage(data: string) {
		if (data === 'pong') return;
		let msg: { type?: string; version?: string };
		try {
			msg = JSON.parse(data);
		} catch {
			return;
		}
		if (msg.type === 'live') return this.#emitLive();
		// A (re)connect may have missed a push: read the live run again.
		if (msg.type === 'hello') this.#emitLive();
		if (typeof msg.version !== 'string' || !msg.version) return;
		// "hello" on (re)connect tells us if we missed a change while offline.
		const missed = msg.type === 'hello' && this.version !== null && msg.version !== this.version;
		const changed = msg.type === 'changed' && msg.version !== this.version;
		if (msg.type === 'hello' && this.version === null) this.version = msg.version;
		if (missed || changed) {
			this.version = msg.version;
			void this.#refresh();
			// The tab's page copies of other pages catch up too (hooks.client.ts, instant.ts).
			if (typeof window !== 'undefined')
				window.dispatchEvent(new CustomEvent('cv:changed', { detail: ROTA_DEP }));
		}
	}

	#onVisible = () => {
		if (this.#stopped || document.visibilityState !== 'visible') return;
		if (!this.#ws) {
			this.#attempt = 0;
			this.#connect();
		}
	};
}
