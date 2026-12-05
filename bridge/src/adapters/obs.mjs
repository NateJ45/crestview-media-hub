// OBS, read only, through obs-websocket 5 (built into OBS 28 and later; Tools > WebSocket Server
// Settings, port 4455, with a password). The bridge subscribes to output events and asks for the
// stream's status every 10 seconds. It sends no request that changes anything in OBS: only
// GetStreamStatus and GetRecordStatus. `ObsSession` is the protocol as a pure state machine
// (tested in test/bridge.test.mjs); `ObsAdapter` gives it a socket.
import { createHash } from 'node:crypto';
import { obsEvent, obsStatus } from '../messages.mjs';

const OUTPUTS = 1 << 6; // EventSubscription.Outputs
const POLL_MS = 10_000;
const DROP_EVERY_MS = 60_000;
/** The only requests the bridge ever sends to OBS. */
export const OBS_READ_REQUESTS = ['GetStreamStatus', 'GetRecordStatus'];

const sha = (s) => createHash('sha256').update(s).digest('base64');

/**
 * obs-websocket 5's authentication string for a password, salt and challenge. The protocol fixes
 * this (base64 SHA-256 of password plus salt, then of that plus the challenge); it is a
 * challenge answer sent to OBS, never a stored password hash, so a slow hash does not apply.
 */
export const obsAuth = (password, salt, challenge) => sha(sha(password + salt) + challenge);

export class ObsSession {
	constructor(password = '', now = () => Date.now()) {
		this.password = password;
		this.now = now;
		this.identified = false;
		this.streaming = false;
		this.recording = false;
		this.skipped = 0;
		this.dropBase = 0;
		this.dropAt = 0;
		this.n = 0;
	}

	/** A request frame (read-only types only). */
	request(requestType) {
		if (!OBS_READ_REQUESTS.includes(requestType)) throw new Error(`${requestType} is not allowed`);
		return { op: 6, d: { requestType, requestId: `r${++this.n}` } };
	}

	status() {
		return obsStatus({
			connected: this.identified,
			streaming: this.streaming,
			recording: this.recording,
			dropped: this.skipped
		});
	}

	/**
	 * One message from OBS in; what to send back, the events to report and whether the status
	 * may have changed out.
	 */
	handle(msg) {
		const out = { send: [], events: [], changed: false };
		const d = msg?.d ?? {};
		if (msg?.op === 0) {
			const auth = d.authentication;
			out.send.push({
				op: 1,
				d: {
					rpcVersion: 1,
					eventSubscriptions: OUTPUTS,
					...(auth ? { authentication: obsAuth(this.password, auth.salt, auth.challenge) } : {})
				}
			});
		} else if (msg?.op === 2) {
			this.identified = true;
			out.changed = true;
			out.send.push(this.request('GetStreamStatus'), this.request('GetRecordStatus'));
		} else if (msg?.op === 5) {
			const e = d.eventData ?? {};
			if (d.eventType === 'StreamStateChanged' && typeof e.outputActive === 'boolean') {
				if (e.outputActive !== this.streaming) {
					this.streaming = e.outputActive;
					out.events.push(obsEvent(this.streaming ? 'stream-start' : 'stream-stop'));
					if (this.streaming) this.skipped = this.dropBase = 0;
					out.changed = true;
				}
			} else if (d.eventType === 'RecordStateChanged' && typeof e.outputActive === 'boolean') {
				if (e.outputActive !== this.recording) {
					this.recording = e.outputActive;
					out.events.push(obsEvent(this.recording ? 'record-start' : 'record-stop'));
					out.changed = true;
				}
			}
		} else if (msg?.op === 7) {
			const r = d.responseData ?? {};
			if (!d.requestStatus?.result) return out;
			if (d.requestType === 'GetStreamStatus') {
				const active = !!r.outputActive;
				if (active !== this.streaming) {
					// Joined mid-stream (or missed an event): no start or stop is invented.
					this.streaming = active;
					out.changed = true;
				}
				const skipped = Number.isSafeInteger(r.outputSkippedFrames) ? r.outputSkippedFrames : 0;
				if (skipped < this.skipped) this.dropBase = 0;
				if (skipped !== this.skipped) out.changed = true;
				this.skipped = skipped;
				// Dropped frames go on the timeline at most once a minute, as the count since the last.
				const fresh = this.skipped - this.dropBase;
				if (this.streaming && fresh > 0 && this.now() - this.dropAt >= DROP_EVERY_MS) {
					out.events.push(obsEvent('drop', fresh));
					this.dropBase = this.skipped;
					this.dropAt = this.now();
				}
			} else if (d.requestType === 'GetRecordStatus') {
				const active = !!r.outputActive;
				if (active !== this.recording) {
					this.recording = active;
					out.changed = true;
				}
			}
		}
		return out;
	}

	lost() {
		this.identified = false;
		this.streaming = false;
		this.recording = false;
	}
}

export class ObsAdapter {
	/** @param {{ url: string, password?: string }} config */
	constructor(config, { report, event, log = () => {}, WebSocketImpl = globalThis.WebSocket }) {
		this.config = config;
		this.report = report;
		this.event = event;
		this.log = log;
		this.WebSocketImpl = WebSocketImpl;
		this.session = new ObsSession(config.password ?? '');
		this.stopped = false;
	}

	start() {
		this.stopped = false;
		this.report(this.session.status());
		this.#connect();
		this.poll = setInterval(() => {
			if (this.ws?.readyState === 1 && this.session.identified)
				this.ws.send(JSON.stringify(this.session.request('GetStreamStatus')));
		}, POLL_MS);
	}

	stop() {
		this.stopped = true;
		clearInterval(this.poll);
		clearTimeout(this.retry);
		try {
			this.ws?.close();
		} catch {
			// Gone.
		}
	}

	#connect() {
		if (this.stopped) return;
		const ws = new this.WebSocketImpl(this.config.url || 'ws://127.0.0.1:4455');
		this.ws = ws;
		ws.onmessage = (e) => {
			let msg;
			try {
				msg = JSON.parse(String(e.data));
			} catch {
				return;
			}
			const out = this.session.handle(msg);
			for (const f of out.send) ws.send(JSON.stringify(f));
			for (const ev of out.events) this.event(ev);
			if (out.changed) this.report(this.session.status());
		};
		ws.onerror = () => {};
		ws.onclose = (e) => {
			const was = this.session.identified;
			this.session.lost();
			this.report(this.session.status());
			if (e.code === 4009) this.log('OBS refused the password: check obs.password in the config');
			else if (was) this.log('Lost OBS; retrying');
			if (!this.stopped) this.retry = setTimeout(() => this.#connect(), 5000);
		};
	}
}
