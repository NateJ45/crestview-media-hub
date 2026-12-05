// Presence in the browser (docs/REFERENCE.md "Team chat", DESIGN.md "Chat"). One heartbeat loop per tab,
// started by `PresenceBeat` in the team frame while chat is open to the person: a POST every
// minute while the page is visible, saying whether it saw input in the last 10 minutes. The answer
// is online, idle or offline for the people this person may see (the open room's people and their
// DM partners), keyed by opaque ids. Never a time, never stored in the browser.
import { HEARTBEAT_MS, IDLE_MS, type Presence } from './chat.js';

class PresenceState {
	/** Opaque id to online, idle or offline. */
	map = $state<Record<string, Presence>>({});
	/** The room on screen, so the answer covers its people. */
	room = $state<string | null>(null);
	private lastInput = Date.now();
	private timer: ReturnType<typeof setInterval> | null = null;
	private stops: (() => void)[] = [];

	merge(next: Record<string, string>) {
		this.map = { ...this.map, ...(next as Record<string, Presence>) };
	}

	of(pid: string | undefined): Presence | null {
		return pid ? (this.map[pid] ?? 'offline') : null;
	}

	async beat() {
		if (typeof document === 'undefined' || document.visibilityState !== 'visible') return;
		try {
			const res = await fetch('/my/chat/presence', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({
					op: 'beat',
					active: Date.now() - this.lastInput < IDLE_MS,
					room: this.room
				})
			});
			if (res.ok) this.merge(((await res.json()) as { presence: Record<string, string> }).presence);
		} catch {
			// Offline: try again on the next beat.
		}
	}

	start() {
		if (this.timer || typeof window === 'undefined') return;
		const input = () => (this.lastInput = Date.now());
		const seen = () => document.visibilityState === 'visible' && void this.beat();
		for (const e of ['pointerdown', 'keydown', 'scroll', 'touchstart'] as const)
			window.addEventListener(e, input, { passive: true });
		document.addEventListener('visibilitychange', seen);
		this.stops = [
			() => {
				for (const e of ['pointerdown', 'keydown', 'scroll', 'touchstart'] as const)
					window.removeEventListener(e, input);
			},
			() => document.removeEventListener('visibilitychange', seen)
		];
		void this.beat();
		this.timer = setInterval(() => void this.beat(), HEARTBEAT_MS);
	}

	stop() {
		if (this.timer) clearInterval(this.timer);
		this.timer = null;
		for (const s of this.stops) s();
		this.stops = [];
	}

	/** The person's own Invisible choice; true when the server kept it. */
	async setInvisible(on: boolean): Promise<boolean> {
		try {
			const res = await fetch('/my/chat/presence', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ op: 'invisible', on })
			});
			return res.ok;
		} catch {
			return false;
		}
	}
}

export const presence = new PresenceState();
