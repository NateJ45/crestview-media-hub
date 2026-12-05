// The X32, read only, over OSC on UDP port 10023 (firmware 4.x). The bridge only ASKS: an OSC
// message with no arguments is a query, and it never sends one with a value, so it cannot change
// the desk. It asks for the scene last recalled, its name and whether the pastor's mic channel is
// on, and sends /xremote every 9 seconds so the desk tells it about changes. No levels or audio.
// Build and test it against the X32 emulator or the fake in test/, never a desk in use.
// `X32Session` is the pure part (tested); `X32Adapter` gives it a UDP socket.
import dgram from 'node:dgram';
import { decodeOsc, encodeOsc } from '../osc.mjs';
import { x32Status } from '../messages.mjs';

const KEEP_MS = 9000;
const POLL_MS = 10_000;
/** No answer for this long and the desk reads "not answering". */
export const X32_SILENT_MS = 20_000;

const pad = (n, w) => String(n).padStart(w, '0');

export class X32Session {
	/** @param {number} channel the pastor's mic channel, 1 to 32 (0 = not watched) */
	constructor(channel = 0, now = () => Date.now()) {
		this.channel = Number.isInteger(channel) && channel >= 1 && channel <= 32 ? channel : 0;
		this.now = now;
		this.heardAt = 0;
		this.sceneIndex = -1;
		this.scene = '';
		this.mic = 'unknown';
	}

	get micPath() {
		return this.channel ? `/ch/${pad(this.channel, 2)}/mix/on` : null;
	}

	/** The queries to send each round (addresses only: a query never carries a value). */
	queries() {
		return ['/info', '/-show/prepos/current', ...(this.micPath ? [this.micPath] : [])];
	}

	get connected() {
		return this.heardAt > 0 && this.now() - this.heardAt < X32_SILENT_MS;
	}

	status() {
		return x32Status({ connected: this.connected, scene: this.scene, pastorMic: this.mic });
	}

	/** One reply in; follow-up queries out and whether the status changed. */
	handle({ address, args }) {
		const before = JSON.stringify(this.status());
		this.heardAt = this.now();
		const follow = [];
		if (address === '/-show/prepos/current' && Number.isInteger(args[0])) {
			if (args[0] !== this.sceneIndex) {
				this.sceneIndex = args[0];
				if (this.sceneIndex < 0) this.scene = '';
			}
			if (this.sceneIndex >= 0)
				follow.push(`/-show/showfile/scene/${pad(this.sceneIndex, 3)}/name`);
		} else if (
			this.sceneIndex >= 0 &&
			address === `/-show/showfile/scene/${pad(this.sceneIndex, 3)}/name` &&
			typeof args[0] === 'string'
		) {
			this.scene = args[0];
		} else if (address === this.micPath && Number.isInteger(args[0])) {
			this.mic = args[0] === 1 ? 'on' : 'muted';
		}
		return { follow, changed: JSON.stringify(this.status()) !== before };
	}
}

export class X32Adapter {
	/** @param {{ host: string, port?: number, pastorChannel?: number }} config */
	constructor(config, { report, log = () => {} }) {
		if (!config.host) throw new Error('x32.host is missing from the config');
		this.host = config.host;
		this.port = config.port || 10023;
		this.session = new X32Session(config.pastorChannel ?? 0);
		this.report = report;
		this.log = log;
	}

	#ask(address) {
		this.sock?.send(encodeOsc(address), this.port, this.host);
	}

	start() {
		this.sock = dgram.createSocket('udp4');
		this.sock.on('message', (buf) => {
			let msg;
			try {
				msg = decodeOsc(buf);
			} catch {
				return;
			}
			const out = this.session.handle(msg);
			for (const a of out.follow) this.#ask(a);
			if (out.changed) this.report(this.session.status());
		});
		this.sock.on('error', (e) => this.log(`X32 socket: ${e.code ?? e.message}`));
		this.sock.bind(0, () => {
			const round = () => this.session.queries().forEach((a) => this.#ask(a));
			this.#ask('/xremote');
			round();
			this.keep = setInterval(() => this.#ask('/xremote'), KEEP_MS);
			this.poll = setInterval(() => {
				round();
				// Silence is a change too: the lamp moves to "not answering".
				this.report(this.session.status());
			}, POLL_MS);
		});
		this.report(this.session.status());
	}

	stop() {
		clearInterval(this.keep);
		clearInterval(this.poll);
		try {
			this.sock?.close();
		} catch {
			// Gone.
		}
	}
}
