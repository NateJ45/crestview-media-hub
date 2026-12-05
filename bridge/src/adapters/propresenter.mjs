// ProPresenter 7, read only, through its network API (Settings > Network > Enable Network, the
// port it shows). The bridge holds one streaming GET open on /v1/presentation/active?chunked=true
// and takes ONLY the presentation's title from each update: the slides' words never leave this
// file. If streaming is not offered it asks the same address every 3 seconds instead. GET only:
// nothing is ever triggered in ProPresenter.
import { ppStatus } from '../messages.mjs';

const POLL_MS = 3000;
const RETRY_MS = 5000;

/** The presentation's title from an update, or '' (never anything else from it). */
export function presentationName(update) {
	const name = update?.presentation?.id?.name;
	return typeof name === 'string' ? name : '';
}

/** Splits a chunked stream into JSON objects (ProPresenter separates them with a blank line). */
export class ChunkSplitter {
	constructor() {
		this.buf = '';
	}

	/** @returns {object[]} the whole objects in what has arrived so far */
	push(text) {
		this.buf += text;
		const parts = this.buf.split(/\r?\n\r?\n/);
		this.buf = parts.pop() ?? '';
		if (this.buf.length > 1_000_000) this.buf = '';
		const out = [];
		for (const p of parts) {
			const t = p.trim();
			if (!t) continue;
			try {
				out.push(JSON.parse(t));
			} catch {
				// A broken chunk is skipped.
			}
		}
		return out;
	}
}

export class ProPresenterAdapter {
	/** @param {{ url: string }} config */
	constructor(config, { report, log = () => {}, fetchImpl = globalThis.fetch }) {
		this.base = (config.url || 'http://127.0.0.1:1025').replace(/\/+$/, '');
		this.report = report;
		this.log = log;
		this.fetch = fetchImpl;
		this.stopped = false;
		this.connected = false;
	}

	start() {
		this.stopped = false;
		this.#say(false, '');
		void this.#loop();
	}

	stop() {
		this.stopped = true;
		this.abort?.abort();
		clearTimeout(this.timer);
	}

	#say(connected, presentation) {
		if (connected !== this.connected && !connected && this.connected)
			this.log('Lost ProPresenter; retrying');
		this.connected = connected;
		this.report(ppStatus({ connected, presentation }));
	}

	async #loop() {
		while (!this.stopped) {
			try {
				await this.#stream();
			} catch {
				this.#say(false, '');
			}
			if (this.stopped) return;
			await new Promise((r) => (this.timer = setTimeout(r, RETRY_MS)));
		}
	}

	async #stream() {
		this.abort = new AbortController();
		const res = await this.fetch(`${this.base}/v1/presentation/active?chunked=true`, {
			signal: this.abort.signal,
			headers: { accept: 'application/json' }
		});
		if (res.status === 204) {
			this.#say(true, '');
			return this.#poll();
		}
		if (!res.ok || !res.body) return this.#poll();
		const split = new ChunkSplitter();
		const decoder = new TextDecoder();
		this.#say(true, '');
		for await (const chunk of res.body) {
			for (const update of split.push(decoder.decode(chunk, { stream: true })))
				this.#say(true, presentationName(update));
		}
		this.#say(false, '');
	}

	/** No streaming: ask every few seconds until ProPresenter goes away. */
	async #poll() {
		while (!this.stopped) {
			const res = await this.fetch(`${this.base}/v1/presentation/active`, {
				headers: { accept: 'application/json' }
			});
			if (res.status === 204) this.#say(true, '');
			else if (res.ok) this.#say(true, presentationName(await res.json().catch(() => null)));
			else throw new Error(`ProPresenter answered ${res.status}`);
			await new Promise((r) => (this.timer = setTimeout(r, POLL_MS)));
		}
	}
}
