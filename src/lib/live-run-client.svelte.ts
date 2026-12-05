// A screen's view of the live run. D1 is the truth (GET /live/state); the realtime socket only
// says "look again". While a run is live the screen also polls, so a missed push or a sleeping
// sidecar costs seconds, not the service. A dropped connection keeps the last state and says so.
//
//   const lr = new LiveRunClient(data.live, socket);
//   onMount(() => lr.start());        // returns the stop function
//   $effect(() => lr.apply(data.live));
import { browser } from '$app/env';
import { createContext } from 'svelte';
import {
	HEARTBEAT_MS,
	IDLE_POLL_MS,
	FAST_POLL_MS,
	POLL_MS,
	RESUME_WINDOW_MS,
	type LiveState
} from '#lib/live-run.js';
import type { LiveRota } from '#lib/live.svelte.js';
import { playSound } from '#lib/sound.js';
import { toast } from '#lib/toast.svelte.js';

/** The (team) and worship layouts share their socket with the pages under them. */
export const [getLiveSocket, setLiveSocket] = createContext<LiveRota>();

export function liveSocket(): LiveRota | undefined {
	try {
		return getLiveSocket();
	} catch {
		return undefined;
	}
}

const PREF = { single: 'cv-live-single', haptic: 'cv-live-haptic', dim: 'cv-booth-dim' } as const;
export type LivePref = keyof typeof PREF;

function readPref(key: LivePref): boolean {
	try {
		return localStorage.getItem(PREF[key]) === 'on';
	} catch {
		return false;
	}
}

export type WakeState = 'on' | 'off' | 'unsupported';

export class LiveRunClient {
	state = $state() as LiveState;
	/** This screen cannot reach the hub: it is showing the last thing it heard. */
	offline = $state(false);
	/** An action is on its way: the buttons wait, so a double tap sends once. */
	busy = $state(false);
	/** Why the last action did nothing. */
	message = $state('');
	/** The device clock, ticking while a run is live, for the readouts. */
	clock = $state(Date.now());
	wake = $state<WakeState>('off');
	single = $state(false);
	haptic = $state(false);
	dim = $state(false);

	/** Server clock minus device clock. */
	offset = 0;
	#socket: LiveRota | undefined;
	#onPush: (() => void) | undefined;
	/** A wall screen (the booth TV): it reads, never beats for the caller, so "Caller reconnecting" stays true. */
	#watchOnly = false;
	#lock: WakeLockSentinel | null = null;
	#timers: ReturnType<typeof setInterval>[] = [];
	#unsubscribe: (() => void) | undefined;
	#looking: Promise<void> | null = null;
	#again = false;
	#started = false;
	#polledAt = 0;
	#beatAt = 0;

	constructor(
		initial: LiveState,
		socket?: LiveRota,
		onPush?: () => void,
		o: { watchOnly?: boolean } = {}
	) {
		this.state = initial;
		this.offset = browser ? Date.parse(initial.now) - Date.now() : 0;
		this.#socket = socket;
		this.#onPush = onPush;
		this.#watchOnly = !!o.watchOnly;
	}

	get live(): boolean {
		return this.state.run?.state === 'live';
	}

	/** Takes a newer state; an answer that arrived late is dropped. */
	apply = (next: LiveState): void => {
		if (!next?.now || next.now < this.state.now) return;
		const before = this.state.run;
		this.state = next;
		// A run is on again (taken back, or another started): an old "Service ended" has no Undo left.
		if (next.run?.state === 'live') this.dismissEnd();
		this.offset = Date.parse(next.now) - Date.now();
		const run = next.run;
		const moved =
			run?.state === 'live' &&
			before?.state === 'live' &&
			before.id === run.id &&
			before.current !== run.current;
		if (moved && !run.youAreCaller) this.#feel();
		if (this.#started) void this.#syncWake();
	};

	#feel() {
		if (this.haptic) navigator.vibrate?.(40);
		// Silent unless the person turned sounds on in their menu.
		playSound('tick');
	}

	start = (): (() => void) => {
		if (!browser || this.#started) return this.stop;
		this.#started = true;
		this.single = readPref('single');
		this.haptic = readPref('haptic');
		this.dim = readPref('dim');
		this.offset = Date.parse(this.state.now) - Date.now();
		this.#polledAt = Date.now();
		this.#unsubscribe = this.#socket?.onLive(() => {
			void this.refresh();
			this.#onPush?.();
		});
		this.#timers = [setInterval(this.#tick, 250)];
		document.addEventListener('visibilitychange', this.#visible);
		window.addEventListener('online', this.#visible);
		window.addEventListener('focus', this.#visible);
		window.addEventListener('offline', this.#gone);
		void this.#syncWake();
		return this.stop;
	};

	stop = (): void => {
		this.#started = false;
		this.#unsubscribe?.();
		for (const t of this.#timers) clearInterval(t);
		this.#timers = [];
		if (!browser) return;
		document.removeEventListener('visibilitychange', this.#visible);
		window.removeEventListener('online', this.#visible);
		window.removeEventListener('focus', this.#visible);
		window.removeEventListener('offline', this.#gone);
		void this.#release();
	};

	#tick = () => {
		const now = Date.now();
		if (this.live && now - this.clock >= 900) this.clock = now;
		if (document.visibilityState !== 'visible') return;
		if (
			this.live &&
			!this.#watchOnly &&
			this.state.run!.youAreCaller &&
			now - this.#beatAt >= HEARTBEAT_MS
		) {
			this.#beatAt = now;
			void this.#beat();
			return;
		}
		// A little under the interval, so the quarter-second timer never skips a beat.
		if (now - this.#polledAt >= this.#pollEvery() - 150) void this.refresh();
	};

	/** A live run is read about twice a second while no push socket is open, every 8 seconds with one. */
	#pollEvery(): number {
		if (!this.live) return IDLE_POLL_MS;
		return this.#socket?.status === 'live' ? POLL_MS : FAST_POLL_MS;
	}

	#visible = () => {
		if (document.visibilityState === 'visible') {
			void this.refresh();
			void this.#syncWake();
		} else {
			void this.#release();
		}
	};

	#gone = () => (this.offline = true);

	refresh = (): Promise<void> => {
		if (this.#looking) {
			// Something changed while we were asking: ask once more afterwards.
			this.#again = true;
			return this.#looking;
		}
		this.#polledAt = Date.now();
		this.#looking = (async () => {
			try {
				const res = await fetch('/live/state', { headers: { accept: 'application/json' } });
				if (!res.ok) throw new Error(String(res.status));
				this.apply((await res.json()) as LiveState);
				this.offline = false;
			} catch {
				this.offline = true;
			}
		})().finally(() => {
			this.#looking = null;
			if (this.#again) {
				this.#again = false;
				void this.refresh();
			}
		});
		return this.#looking;
	};

	async #send(url: string, body: Record<string, unknown>) {
		const res = await fetch(url, {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify(body)
		});
		if (!res.ok) throw new Error(String(res.status));
		return (await res.json()) as { ok: boolean; message: string; state: LiveState };
	}

	async #beat() {
		try {
			const r = await this.#send('/live/call', { action: 'beat', runId: this.state.run?.id });
			this.apply(r.state);
			this.offline = false;
			this.#polledAt = Date.now();
		} catch {
			this.offline = true;
		}
	}

	/** One action at a time. Returns whether the server did it. */
	async #act(url: string, body: Record<string, unknown>): Promise<boolean> {
		if (this.busy) return false;
		this.busy = true;
		this.message = '';
		try {
			const r = await this.#send(url, body);
			this.apply(r.state);
			this.offline = false;
			this.message = r.ok ? '' : r.message;
			if (r.ok) this.#onPush?.();
			return r.ok;
		} catch {
			this.message = 'That did not send. Check the connection and try again.';
			void this.refresh();
			return false;
		} finally {
			this.busy = false;
		}
	}

	/** A caller's action (live.call). */
	call = (action: string, extra: Record<string, unknown> = {}): Promise<boolean> =>
		this.#act('/live/call', { action, runId: this.state.run?.id, ...extra });

	/** Something the person says for themselves (team.enter). */
	say = (action: string, extra: Record<string, unknown> = {}): Promise<boolean> =>
		this.#act('/live/me', { action, ...extra });

	/** The show-report sheet is open: a toast would sit under it, so none is raised. */
	reportOpen = false;
	#endToast: number | null = null;

	/**
	 * After the service ends, however it was ended: a toast whose Undo puts the run back, for what
	 * is left of the two minutes. Never while the report sheet is open (the sheet carries the same
	 * "Take the End back"); it comes back when the sheet closes.
	 */
	announceEnd = (runId: string | undefined, ms = RESUME_WINDOW_MS): void => {
		this.dismissEnd();
		if (this.reportOpen || ms < 1000) return;
		this.#endToast = toast.show({
			message: 'Service ended.',
			duration: ms,
			undo: async () => {
				if (!(await this.call('resume', { runId }))) {
					throw new Error(this.message || 'That could not be taken back.');
				}
			}
		});
	};

	dismissEnd = (): void => {
		if (this.#endToast !== null) toast.dismiss(this.#endToast);
		this.#endToast = null;
	};

	setPref = (key: LivePref, on: boolean): void => {
		this[key] = on;
		try {
			localStorage.setItem(PREF[key], on ? 'on' : 'off');
		} catch {
			// private window: the choice lasts for this visit
		}
		if (key === 'haptic' && on) navigator.vibrate?.(20);
	};

	/** The screen stays awake while a run is live and the page is in front. */
	async #syncWake() {
		if (!('wakeLock' in navigator)) {
			this.wake = 'unsupported';
			return;
		}
		if (!this.live || document.visibilityState !== 'visible') return this.#release();
		if (this.#lock && !this.#lock.released) return;
		try {
			const lock = await navigator.wakeLock.request('screen');
			this.#lock = lock;
			this.wake = 'on';
			lock.addEventListener('release', () => {
				if (this.#lock === lock) {
					this.#lock = null;
					this.wake = 'off';
				}
			});
		} catch {
			this.wake = 'off';
		}
	}

	async #release() {
		const lock = this.#lock;
		this.#lock = null;
		if (this.wake === 'on') this.wake = 'off';
		await lock?.release().catch(() => {});
	}
}
