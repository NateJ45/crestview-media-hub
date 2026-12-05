// The one link out to the hub: a WebSocket to the realtime sidecar's /bridge with the bridge
// secret in the Authorization header (Node's built-in WebSocket; no dependency). It reconnects
// with a growing wait, pings every 30 seconds, and keeps up to 50 timeline events while the link
// is down (statuses are not kept: each adapter resends its status every minute anyway).
// The secret is never logged.

const EVENT_QUEUE_MAX = 50;
const PING_MS = 30_000;

export class HubLink {
	/** @param {{ url: string, secret: string, log?: (s: string) => void, WebSocketImpl?: typeof WebSocket }} o */
	constructor({ url, secret, log = () => {}, WebSocketImpl = globalThis.WebSocket }) {
		if (!/^wss?:\/\//.test(url))
			throw new Error('hubUrl must start with wss:// (or ws:// for a local test)');
		if (!secret) throw new Error('The bridge secret is missing from the config');
		this.url = url;
		this.secret = secret;
		this.log = log;
		this.WebSocketImpl = WebSocketImpl;
		this.ws = null;
		this.queue = [];
		this.wait = 1000;
		this.stopped = false;
		this.timer = null;
		this.pinger = null;
		this.refused = 0;
	}

	get open() {
		return this.ws?.readyState === 1;
	}

	start() {
		this.stopped = false;
		this.#connect();
	}

	stop() {
		this.stopped = true;
		clearTimeout(this.timer);
		clearInterval(this.pinger);
		try {
			this.ws?.close(1000, 'bridge stopping');
		} catch {
			// Already closed.
		}
	}

	/** Send one message; an event waits for the link if it is down, a status is dropped. */
	send(msg) {
		const frame = JSON.stringify(msg);
		if (this.open) {
			this.ws.send(frame);
			return true;
		}
		if (msg.type === 'obs.event') {
			this.queue.push(frame);
			if (this.queue.length > EVENT_QUEUE_MAX) this.queue.shift();
		}
		return false;
	}

	#connect() {
		if (this.stopped) return;
		const ws = new this.WebSocketImpl(this.url, {
			headers: { authorization: `Bearer ${this.secret}` }
		});
		this.ws = ws;
		ws.onopen = () => {
			this.wait = 1000;
			this.log('Connected to the hub');
			for (const frame of this.queue.splice(0)) ws.send(frame);
			clearInterval(this.pinger);
			this.pinger = setInterval(() => this.open && ws.send('ping'), PING_MS);
			this.onopen?.();
		};
		ws.onmessage = (e) => {
			if (typeof e.data === 'string' && e.data.startsWith('{"type":"cmd"')) {
				// The hub's one command (a stage message); the bridge checks its signature itself.
				try {
					this.oncommand?.(JSON.parse(e.data));
				} catch {
					// Not JSON: ignored.
				}
				return;
			}
			if (typeof e.data === 'string' && e.data.includes('"refused"')) {
				this.refused++;
				this.log('The hub refused a message (it did not match the allowed shapes)');
			}
		};
		ws.onerror = () => {};
		ws.onclose = (e) => {
			clearInterval(this.pinger);
			if (this.stopped) return;
			if (e.code === 4000) this.log('Another bridge connected to the hub; this one will retry');
			else
				this.log(
					`Hub link closed (${e.code || 'no code'}); retrying in ${Math.round(this.wait / 1000)} s`
				);
			this.timer = setTimeout(() => this.#connect(), this.wait);
			this.wait = Math.min(this.wait * 2, 60_000);
		};
	}
}

/**
 * Sends a status when it changes and again every minute (so the hub's "last heard from" stays
 * fresh), through `send`.
 */
export class Reporter {
	/** @param {(msg: object) => void} send */
	constructor(send, everyMs = 60_000) {
		this.send = send;
		this.last = null;
		this.timer = setInterval(() => this.last && this.send(this.last), everyMs);
		this.timer.unref?.();
	}

	report(msg) {
		const same = this.last && JSON.stringify(this.last) === JSON.stringify(msg);
		this.last = msg;
		if (!same) this.send(msg);
	}

	stop() {
		clearInterval(this.timer);
	}
}
