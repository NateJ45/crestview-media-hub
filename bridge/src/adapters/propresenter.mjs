// ProPresenter 7, read only, through its network API (Settings > Network > Enable Network, the
// port it shows). The bridge holds one streaming GET open on /v1/presentation/active?chunked=true
// and takes ONLY the presentation's title from each update: the slides' words never leave this
// file. If streaming is not offered it asks the same address every 3 seconds instead.
//
// Reads are GET only. It also reads the loaded playlist's name and its presentations' TITLES
// every 30 seconds (/v1/playlist/active, then /v1/playlist/<id>), never slide words. The ONE
// write is the stage message the hub may send (PUT or DELETE /v1/stage/message): only when this
// PC's config says "allowStageMessage": true, only after commands.mjs has checked the hub's
// signature, and nothing else is ever triggered in ProPresenter.
import { cleanText, ppPlaylist, ppStatus } from '../messages.mjs';

const POLL_MS = 3000;
const PLAYLIST_MS = 30_000;

/** The active playlist's id and name from /v1/playlist/active, in whichever shape this version uses. */
export function activePlaylistRef(update) {
	const cand = [update?.presentation?.playlist, update?.playlist, update].find(
		(c) => c && typeof c === 'object' && c.id
	);
	const id = cand?.id;
	const uuid = typeof id === 'object' ? id?.uuid : typeof id === 'string' ? id : '';
	const name = typeof id === 'object' ? id?.name : cand?.name;
	return typeof uuid === 'string' && uuid ? { uuid, name: cleanText(name) } : null;
}

/** The titles of a playlist's presentations (never anything else from it). */
export function playlistTitles(playlist) {
	const items = Array.isArray(playlist?.items) ? playlist.items : [];
	return items
		.filter((i) => !i?.type || i.type === 'presentation')
		.map((i) => cleanText(i?.id?.name))
		.filter(Boolean);
}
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
	constructor(
		config,
		{ report, reportPlaylist = () => {}, log = () => {}, fetchImpl = globalThis.fetch }
	) {
		this.allowStage = config.allowStageMessage === true;
		this.reportPlaylist = reportPlaylist;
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
		void this.#playlistLoop();
	}

	/** The hub's stage message (or its clear), after commands.mjs has checked it. True when sent. */
	async stage(op, text) {
		if (!this.allowStage) {
			this.log('A stage message arrived but allowStageMessage is off in the config; ignored');
			return false;
		}
		try {
			const url = `${this.base}/v1/stage/message`;
			const res =
				op === 'stage'
					? await this.fetch(url, {
							method: 'PUT',
							headers: { 'content-type': 'application/json' },
							body: JSON.stringify(text)
						})
					: await this.fetch(url, { method: 'DELETE' });
			if (!res.ok) this.log(`ProPresenter answered ${res.status} to the stage message`);
			return res.ok;
		} catch {
			this.log('Could not reach ProPresenter for the stage message');
			return false;
		}
	}

	async #playlistLoop() {
		while (!this.stopped) {
			let found = null;
			if (this.connected) {
				try {
					const res = await this.fetch(`${this.base}/v1/playlist/active`, {
						headers: { accept: 'application/json' }
					});
					const ref = res.ok ? activePlaylistRef(await res.json().catch(() => null)) : null;
					if (ref) {
						const pl = await this.fetch(
							`${this.base}/v1/playlist/${encodeURIComponent(ref.uuid)}`,
							{ headers: { accept: 'application/json' } }
						);
						if (pl.ok) {
							const body = await pl.json().catch(() => null);
							found = { name: ref.name || cleanText(body?.id?.name), items: playlistTitles(body) };
						}
					}
				} catch {
					// Not reachable now: reported as no playlist.
				}
			}
			this.reportPlaylist(
				ppPlaylist({ connected: !!found?.name, name: found?.name, items: found?.items })
			);
			await new Promise((r) => (this.plTimer = setTimeout(r, PLAYLIST_MS)));
		}
	}

	stop() {
		this.stopped = true;
		this.abort?.abort();
		clearTimeout(this.timer);
		clearTimeout(this.plTimer);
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
