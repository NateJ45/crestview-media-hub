// The chat connection's state, for the slim bar under the frame's top (docs/REFERENCE.md "Team
// chat", "Connection"). Two things feed it: the browser's own online and offline events, and the
// open room's socket (`Feed` says when it opened and when it dropped). It says "Offline" the
// moment the browser does, and "Reconnecting" once the socket has been gone for three seconds
// while the browser still thinks it is online. When the connection comes back it tells whoever
// asked (the room, the room list) so they read again once, and the unsent messages go out.
// Memory only: nothing here is stored.

/** The socket must be gone this long before the bar says "Reconnecting". */
export const RECONNECT_AFTER_MS = 3_000;

export type ConnectionBar = 'offline' | 'reconnecting' | null;

/** What the bar shows: offline wins, "Reconnecting" only after the grace time. Pure. */
export function barFor(online: boolean, socketGone: boolean): ConnectionBar {
	if (!online) return 'offline';
	return socketGone ? 'reconnecting' : null;
}

class Connection {
	online = $state(true);
	/** The watched room's socket has been down past the grace time. */
	gone = $state(false);
	private wasDown = false;
	private timer: ReturnType<typeof setTimeout> | undefined;
	private asked = new Set<() => void>();

	get bar(): ConnectionBar {
		return barFor(this.online, this.gone);
	}
	get offline() {
		return !this.online;
	}

	/** Called by whoever hears the browser: window events. Returns a stop function. */
	start(): () => void {
		if (typeof window === 'undefined') return () => {};
		this.online = navigator.onLine;
		const up = () => {
			this.online = true;
			this.back();
		};
		const down = () => (this.online = false);
		window.addEventListener('online', up);
		window.addEventListener('offline', down);
		return () => {
			window.removeEventListener('online', up);
			window.removeEventListener('offline', down);
			this.leave();
		};
	}

	/** The room's socket opened (true) or dropped (false). */
	socket(open: boolean) {
		clearTimeout(this.timer);
		if (open) {
			const was = this.wasDown;
			this.gone = false;
			this.wasDown = false;
			if (was) this.back();
			return;
		}
		this.wasDown = true;
		this.timer = setTimeout(() => (this.gone = true), RECONNECT_AFTER_MS);
	}

	/** No room is watched any more: the bar has nothing to say about a socket. */
	leave() {
		clearTimeout(this.timer);
		this.gone = false;
		this.wasDown = false;
	}

	/** Ask to be told when the connection is back (offline ended, or the socket reopened). */
	onBack(cb: () => void): () => void {
		this.asked.add(cb);
		return () => this.asked.delete(cb);
	}

	private back() {
		for (const cb of [...this.asked]) cb();
	}
}

export const connection = new Connection();
