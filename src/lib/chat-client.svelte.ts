// The browser side of one room (or one thread inside it): messages from the hub's JSON door
// (/my/chat/api), pending lines, reactions, the socket nudge and the 20 second poll. Used by
// ChatRoom (the room) and ThreadPanel (one thread). The socket only carries a counter; on a nudge
// this asks the hub again. Nothing here is trusted by the server: every call is re-checked there.
import { untrack } from 'svelte';
import { roomRead, roomReading } from '#lib/chat-seen.svelte.js';
import type { ChatMessage, Reaction } from '#lib/chat.js';
import { roomMemory } from '#lib/chat-instant-client.js';
import { connection } from '#lib/chat-connection.svelte.js';
import { drainQueue, type Sent } from '#lib/chat-queue.js';
import { TYPING_CLEAR_MS, shouldSendTyping, typingFrame } from '#lib/chat-typing.js';

const API = '/my/chat/api';
const PICTURES = '/my/chat/pictures';
const POLL_MS = 20_000;

export interface Reply {
	messages: ChatMessage[];
	rev: number;
	unread: number;
	readUpTo: number;
	mayPost: boolean;
	react: boolean;
	moderate: boolean;
	oversee: boolean;
	pin: boolean;
	ticket: string | null;
	/** Earlier messages than the first one are on the hub (scroll up for them). */
	older?: boolean;
	/** Later messages than the last one are on the hub (this is a page around an old message). */
	newer?: boolean;
	/** A reply thread only: the viewer follows it. */
	following?: boolean;
}

/** A message on its way: shown at once, dimmed, with Try again if it fails. */
export interface Pending {
	key: number;
	body: string;
	replyTo: number | null;
	/** An inline reply (build A1): the room message this answers. */
	ref?: number | null;
	/** A thread reply that is also copied into the room ("Also send to <room>"). */
	alsoSend?: boolean;
	failed: boolean;
	/** A picture on its way (step 5): the prepared file and a local preview of it. */
	picture?: { blob: Blob; name: string; preview: string; alt?: string; spoiler?: boolean };
	/** Build A2: files already uploaded, a poll or a card going with the words. */
	extra?: Extra;
	/** What the pending line says about the extra ("2 files", "Poll", "Event card"). */
	extraWords?: string;
	/** Held in memory because the connection was down: it goes out, in order, when it is back. */
	queued?: boolean;
}

/** What a message may carry besides words (build A2). Files are uploaded first; these are ids. */
export interface Extra {
	files?: string[];
	poll?: {
		question: string;
		options: string[];
		hours: number;
		hideResults: boolean;
		suggest: boolean;
	};
	card?: { kind: 'event' | 'shoot'; id: string };
}

export type SendResult = { ok: true; id?: number } | { ok: false; message: string; keep: boolean };

/** A picture as the composer hands it over: the prepared file, alt text and "tap to show". */
export interface OutPicture {
	blob: Blob;
	name: string;
	alt?: string;
	spoiler?: boolean;
}

const messageOf = async (res: Response) =>
	((await res.json().catch(() => null)) as { message?: string } | null)?.message;

export type ReportResult = { ok: boolean; message: string };

/** A report's answer from either JSON door, as words for the reporter. */
export async function sendReport(req: Promise<Response>): Promise<ReportResult> {
	try {
		const res = await req;
		const message = await messageOf(res);
		return {
			ok: res.ok,
			message: message ?? (res.ok ? 'Sent to the leaders.' : 'That did not send. Try again.')
		};
	} catch {
		return { ok: false, message: 'That did not send. Check your connection and try again.' };
	}
}

export class Feed {
	messages = $state<ChatMessage[]>([]);
	pending = $state<Pending[]>([]);
	loaded = $state(false);
	gone = $state(false);
	mayPost = $state(false);
	/** A reply thread: does the viewer follow it? Null until the first read. */
	following = $state<boolean | null>(null);
	react = $state(false);
	moderate = $state(false);
	/** chat.oversee: leaders read what was muted or hidden (a muted person still folds for no one here). */
	oversee = $state(false);
	pin = $state(false);
	/** Where this person had read to when the feed first loaded (the "New" line sits after it). */
	openedAt = $state<number | null>(null);
	/** Messages from others after this person's read marker, as the hub counted them (a neutral count). */
	unread = $state(0);
	/** Counts every successful load, so a thread panel can follow its room. */
	loads = $state(0);
	/** History: earlier messages wait on the hub, one is being fetched, and the last try failed. */
	older = $state(false);
	loadingOlder = $state(false);
	olderFailed = $state(false);
	/**
	 * Reading an old spot (a link to an old message, Jump to date): the window is not the present,
	 * so a refresh leaves the messages alone, and "Jump to present" comes back to the latest page.
	 * `newer` is true while later messages are still on the hub.
	 */
	away = $state(false);
	newer = $state(false);
	loadingNewer = $state(false);
	/** "Mark unread from here" was used: this visit stops moving the read marker forward. */
	holdRead = $state(false);
	/** The room is on screen. False while the sheet it sits in is shut (`show`): nothing is read then. */
	shown = $state(true);
	/** First names of the other people typing here now (the hub's answer; see `typingAsk`). */
	typers = $state<string[]>([]);

	private rev = -1;
	private nextKey = 1;
	private ws: WebSocket | null = null;
	private timer: ReturnType<typeof setInterval> | undefined;
	private base: string | undefined;
	private watching = false;
	private stopBack: (() => void) | null = null;
	private retryTimer: ReturnType<typeof setTimeout> | undefined;
	private retries = 0;
	private flushing = false;
	private typingSentAt: number | null = null;
	private typingClear: ReturnType<typeof setTimeout> | undefined;
	private typingAskedAt = 0;

	constructor(
		readonly room: string,
		readonly me: string,
		readonly thread: number | null = null
	) {
		// Instant room switching (chat-instant.ts): the tab's last copy of this room's messages is
		// drawn at once; the first load replaces it. It is only a first paint: `loads` stays 0, so
		// nothing is marked read from a copy, and the "New" line waits for the hub's own answer.
		const seen = thread ? null : (roomMemory?.messages(room) ?? null);
		if (seen) {
			this.messages = seen.messages;
			this.older = !!seen.older;
			this.mayPost = seen.mayPost;
			this.react = seen.react;
			this.moderate = seen.moderate;
			this.oversee = !!seen.oversee;
			this.pin = seen.pin;
			this.loaded = true;
		}
	}

	/** Earlier pages already read stay above the latest page, with no gap and no repeat. */
	private paged = false;
	private withEarlier(latest: ChatMessage[]): ChatMessage[] {
		const first = latest[0]?.id;
		if (!first || !this.messages.length) return latest;
		const kept = this.messages.filter((m) => m.id < first);
		return kept.length ? [...kept, ...latest] : latest;
	}

	private get query() {
		const q = new URLSearchParams({ room: this.room });
		if (this.thread) q.set('thread', String(this.thread));
		return q.toString();
	}

	/** First load, then keep fresh: the socket nudges, the poll covers a dropped one. */
	start(realtimeUrl: string | undefined, watch = true) {
		this.base = realtimeUrl;
		this.watching = watch;
		void this.load(true);
		if (watch) {
			// The connection is back (the browser or the socket): read once more, send what waited.
			this.stopBack = connection.onBack(() => {
				void this.load().then(() => this.flush());
			});
			this.timer = setInterval(
				() => document.visibilityState === 'visible' && void this.load(),
				POLL_MS
			);
		}
	}

	stop() {
		this.stopped = true;
		this.stopTyping();
		this.ws?.close(1000, 'bye');
		this.ws = null;
		clearInterval(this.timer);
		clearTimeout(this.retryTimer);
		clearTimeout(this.typingClear);
		this.timer = undefined;
		this.stopBack?.();
		this.stopBack = null;
		if (this.watching) connection.leave();
	}
	private stopped = false;

	async load(first = false): Promise<Reply | null> {
		try {
			// A room's first load rides on the request the page (or a warm-up) already has in the
			// air, or on its answer if it has just landed: one request to open a room, not two.
			const shared = first && !this.thread ? roomMemory?.first(this.room) : null;
			let d: Reply | null = null;
			if (shared) {
				const r = await shared;
				if (r.gone) {
					this.gone = true;
					return null;
				}
				d = r.reply;
			}
			if (!d) {
				const res = await fetch(`${API}?${this.query}`, {
					headers: { accept: 'application/json' }
				});
				if (res.status === 404 || res.status === 403) {
					this.gone = true;
					if (!this.thread) roomMemory?.forget(this.room);
					return null;
				}
				if (!res.ok) return null;
				d = (await res.json()) as Reply;
				if (!this.thread) roomMemory?.remember(this.room, d);
			}
			if (this.away) {
				// An old spot stays as it is; only what is true of the room as a whole is kept fresh.
			} else {
				this.messages = this.thread ? d.messages : this.withEarlier(d.messages);
				if (!this.thread && !this.paged) this.older = !!d.older;
			}
			this.unread = d.unread;
			this.mayPost = d.mayPost;
			if (this.thread && typeof d.following === 'boolean') this.following = d.following;
			this.react = d.react;
			this.moderate = d.moderate;
			this.oversee = !!d.oversee;
			this.pin = d.pin;
			this.loaded = true;
			if (first) this.openedAt = d.readUpTo;
			// Every read may carry a fresh ticket: a dropped socket is opened again from it.
			if (this.watching) this.connect(d.ticket);
			this.rev = d.rev;
			this.loads += 1;
			// The hub answered, so the connection is up: whatever waited can go.
			if (this.pending.some((p) => p.queued)) void this.flush();
			return d;
		} catch {
			// Offline: the next nudge or poll tries again.
			return null;
		}
	}

	private connect(ticket: string | null) {
		if (!ticket || !this.base || this.ws) return;
		try {
			this.ws = new WebSocket(
				`${this.base.replace(/\/ws$/, '/chat')}?ticket=${encodeURIComponent(ticket)}`
			);
		} catch {
			return;
		}
		const ws = this.ws;
		ws.onopen = () => {
			this.retries = 0;
			connection.socket(true);
		};
		ws.onmessage = (e) => {
			try {
				const m = JSON.parse(String(e.data));
				if (m.type === 'chat' && typeof m.rev === 'number' && m.rev !== this.rev) {
					void this.load();
					// A message landed: whoever was typing has sent it (or stopped).
					if (this.typers.length) void this.typingAsk();
				}
				// Someone is typing here. No person comes with the signal: ask the hub who.
				if (m.type === 'typing' && m.room === this.room) void this.typingAsk();
			} catch {
				// Not ours.
			}
		};
		ws.onclose = () => {
			if (this.ws === ws) this.ws = null;
			if (this.stopped || !this.watching) return;
			connection.socket(false);
			// Try again soon (2, 4, 8 then every 15 seconds): the next read brings a fresh ticket.
			clearTimeout(this.retryTimer);
			const wait = Math.min(2_000 * 2 ** this.retries, 15_000);
			this.retries += 1;
			this.retryTimer = setTimeout(() => void this.load(), wait);
		};
	}

	// ---------- the typing indicator ----------

	private async typingCall(mode: 'on' | 'off' | 'read'): Promise<string[] | null> {
		try {
			const res = await fetch('/my/chat/presence', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ op: 'typing', room: this.room, mode })
			});
			if (!res.ok) return null;
			return ((await res.json()) as { typing?: string[] }).typing ?? [];
		} catch {
			return null;
		}
	}
	private sayTyping() {
		if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(typingFrame(this.room));
	}
	/** Ask the hub who is typing (at most about every second) and clear the line after 8 seconds. */
	async typingAsk() {
		const now = Date.now();
		if (now - this.typingAskedAt < 1_000) return;
		this.typingAskedAt = now;
		const names = await this.typingCall('read');
		if (names) this.setTypers(names);
	}
	setTypers(names: string[]) {
		this.typers = names;
		clearTimeout(this.typingClear);
		if (names.length) this.typingClear = setTimeout(() => (this.typers = []), TYPING_CLEAR_MS);
	}
	/** A key was pressed in the field: say so at most every 5 seconds. Nothing but the room goes out. */
	typing() {
		if (this.thread || !this.watching || this.stopped) return;
		const now = Date.now();
		if (!shouldSendTyping(this.typingSentAt, now)) return;
		this.typingSentAt = now;
		void this.typingCall('on').then((names) => {
			if (names === null) return;
			this.sayTyping();
			this.setTypers(names);
		});
	}
	/** The field emptied or the message went: clear it for the others at once. */
	stopTyping() {
		if (this.typingSentAt === null) return;
		this.typingSentAt = null;
		void this.typingCall('off').then((names) => names && this.sayTyping());
	}

	post(body: Record<string, unknown>) {
		return fetch(API, {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ room: this.room, ...body })
		});
	}

	/** One GET of a page of history from the room's door. Null when the hub says no. */
	private async page(extra: Record<string, string>): Promise<Reply | null> {
		try {
			const q = new URLSearchParams({ room: this.room, ...extra });
			const res = await fetch(`${API}?${q}`, { headers: { accept: 'application/json' } });
			if (!res.ok) return null;
			return (await res.json()) as Reply;
		} catch {
			return null;
		}
	}

	/** Scroll up: the 50 messages before the oldest one shown. Returns how many were added. */
	async loadOlder(): Promise<number> {
		const first = this.messages[0]?.id;
		if (this.thread || !first || !this.older || this.loadingOlder) return 0;
		this.loadingOlder = true;
		this.olderFailed = false;
		try {
			const d = await this.page({ before: String(first) });
			if (!d) {
				this.olderFailed = true;
				return 0;
			}
			const have = new Set(this.messages.map((m) => m.id));
			const add = d.messages.filter((m) => !have.has(m.id));
			this.messages = [...add, ...this.messages];
			this.older = !!d.older && add.length > 0;
			this.paged = true;
			return add.length;
		} finally {
			this.loadingOlder = false;
		}
	}

	/** Open the page around one message (a link to an old one). False if the hub has no such message. */
	async loadAround(id: number): Promise<boolean> {
		if (this.thread) return false;
		const d = await this.page({ around: String(id) });
		if (!d || !d.messages.some((m) => m.id === id)) return false;
		this.messages = d.messages;
		this.older = !!d.older;
		this.paged = true;
		this.newer = !!d.newer;
		this.away = !!d.newer;
		return true;
	}

	/** The first page from a church day on (Jump to date), read as an old spot. */
	async loadFromDay(day: string): Promise<boolean> {
		if (this.thread) return false;
		const d = await this.page({ from: day });
		if (!d || !d.messages.length) return false;
		this.messages = d.messages;
		this.older = !!d.older;
		this.paged = true;
		this.newer = !!d.newer;
		this.away = !!d.newer;
		return true;
	}

	/** Reading an old spot, scroll down: the 50 after the last one shown. */
	async loadNewer(): Promise<number> {
		const last = this.messages.at(-1)?.id;
		if (this.thread || !last || !this.away || this.loadingNewer) return 0;
		this.loadingNewer = true;
		try {
			const d = await this.page({ next: String(last) });
			if (!d) return 0;
			const have = new Set(this.messages.map((m) => m.id));
			const add = d.messages.filter((m) => !have.has(m.id));
			this.messages = [...this.messages, ...add];
			this.newer = !!d.newer;
			if (!d.newer) {
				// Reached the present: from here the latest page keeps it fresh again.
				this.away = false;
				await this.load();
			}
			return add.length;
		} finally {
			this.loadingNewer = false;
		}
	}

	/** "Jump to present": drop the old spot and read the latest page again. */
	async toPresent(): Promise<void> {
		this.away = false;
		this.newer = false;
		this.messages = [];
		this.older = false;
		this.paged = false;
		await this.load();
	}

	/** Mark unread from this message: the marker goes back, and this visit stops moving it forward. */
	async markUnreadFrom(id: number): Promise<boolean> {
		if (this.thread) return false;
		try {
			const res = await this.post({ op: 'unread', id });
			if (!res.ok) return false;
			this.holdRead = true;
			this.openedAt = id - 1;
			return true;
		} catch {
			return false;
		}
	}

	/** Settings "mark a room read when I reach the end": set by the room, read by `markRead`. */
	readAtEnd = false;
	/** The list is scrolled to its newest message (set by `MessageList`). */
	atEnd = true;

	/** Tell the hub how far this person has read, and refresh the rail's counts at most every 10s. */
	markRead() {
		if (this.thread || this.holdRead || !this.shown || document.visibilityState !== 'visible')
			return;
		// "Mark a room read: at the end" (Settings): wait until the reader is at the newest message.
		if (this.readAtEnd && !this.atEnd) return;
		const last = untrack(() => this.messages.at(-1)?.id);
		if (!last) return;
		// The room's count goes from the list at once; the list itself is read again only once
		// this person has settled, so a refresh never stands in front of the next click
		// (chat-seen.svelte.ts).
		roomReading(this.room);
		void this.post({ op: 'read', last })
			.then((res) => res.ok && roomRead(this.room))
			.catch(() => {});
	}

	/**
	 * The sheet this room sits in opened or shut (the live run's crew chat). The room stays drawn
	 * behind a shut sheet, so a half-typed message is kept, but what arrives meanwhile counts as
	 * unread. Each opening is a new visit: its "New" line starts where this person had read to.
	 */
	async show(on: boolean): Promise<void> {
		this.shown = on;
		const d = await this.load();
		if (on || this.shown || !d) return;
		this.openedAt = d.readUpTo;
		this.holdRead = false;
	}

	/** Follow or unfollow this reply thread (the person's own mark). True when the hub kept it. */
	async follow(on: boolean): Promise<boolean> {
		const root = this.thread;
		if (!root) return false;
		try {
			const res = await this.post({ op: 'follow', root, on });
			if (res.ok) this.following = on;
			return res.ok;
		} catch {
			return false;
		}
	}

	/** This person has seen the thread up to its newest reply (their own mark; threads only). */
	markThreadRead() {
		const root = this.thread;
		const last = untrack(() => this.messages.at(-1)?.id);
		if (!root || !last || document.visibilityState !== 'visible') return;
		void this.post({ op: 'threadread', root, last }).catch(() => {});
	}

	/** A reaction or emoji pick counts toward "Recent". Fire and forget. */
	recordEmoji(emoji: string) {
		void this.post({ op: 'emoji', emoji }).catch(() => {});
	}

	// ---------- sending ----------

	async send(
		body: string,
		replyTo: number | null = null,
		ref: number | null = null,
		alsoSend = false
	): Promise<SendResult> {
		this.pending.push({ key: this.nextKey++, body, replyTo, ref, alsoSend, failed: false });
		const p = this.pending[this.pending.length - 1];
		return this.deliver(p);
	}

	/** Send one picture with an optional caption: shown at once from a local preview. */
	async sendPicture(
		picture: OutPicture,
		caption: string,
		replyTo: number | null = null,
		ref: number | null = null
	): Promise<SendResult> {
		const preview = URL.createObjectURL(picture.blob);
		this.pending.push({
			key: this.nextKey++,
			body: caption,
			replyTo,
			ref,
			failed: false,
			picture: { ...picture, preview }
		});
		return this.deliver(this.pending[this.pending.length - 1]);
	}

	/** Send words with files, a poll or a card (build A2). Shown at once as a pending line. */
	async sendWith(
		body: string,
		extra: Extra,
		extraWords: string,
		ref: number | null = null
	): Promise<SendResult> {
		this.pending.push({
			key: this.nextKey++,
			body,
			replyTo: null,
			ref,
			failed: false,
			extra,
			extraWords
		});
		return this.deliver(this.pending[this.pending.length - 1]);
	}

	retry(key: number): Promise<SendResult> | null {
		const p = this.pending.find((x) => x.key === key);
		return p ? this.deliver(p) : null;
	}

	/** Send what waited for the connection, oldest first; one at a time, never overtaking. */
	async flush(): Promise<void> {
		if (this.flushing || connection.offline) return;
		this.flushing = true;
		try {
			await drainQueue(this.pending, async (p) => {
				const a = await this.attempt(p);
				if (a.r === 'refused') {
					// Nobody is looking at the field now: keep the words on the page to try again or edit.
					p.queued = false;
					p.failed = true;
					return 'refused';
				}
				return a.r;
			});
		} finally {
			this.flushing = false;
		}
	}

	/** Drop a pending line (the person chose Edit); its words go back to the field. */
	discard(key: number) {
		const p = this.pending.find((x) => x.key === key);
		if (p?.picture) URL.revokeObjectURL(p.picture.preview);
		this.pending = this.pending.filter((x) => x.key !== key);
	}

	/** A picture goes as a same-origin form (multipart); words alone go as JSON. */
	private postPicture(p: Pending & { picture: NonNullable<Pending['picture']> }) {
		const f = new FormData();
		f.set('room', this.room);
		f.set('body', p.body);
		if (p.replyTo) f.set('replyTo', String(p.replyTo));
		if (p.ref) f.set('ref', String(p.ref));
		if (p.picture.alt) f.set('alt', p.picture.alt);
		if (p.picture.spoiler) f.set('spoiler', '1');
		f.set('file', p.picture.blob, p.picture.name);
		return fetch(PICTURES, { method: 'POST', body: f });
	}

	private async deliver(p: Pending): Promise<SendResult> {
		const a = await this.attempt(p);
		if (a.r === 'sent') return { ok: true, ...(typeof a.id === 'number' ? { id: a.id } : {}) };
		// Held for the connection: the line stays on the page and goes out, in order, when it is back.
		if (a.r === 'queued') return { ok: true };
		// A refusal the person can fix (too long, going quickly) goes back into the field.
		this.discard(p.key);
		return { ok: false, message: a.message, keep: false };
	}

	/** One try at sending a pending line: sent, held for the connection, or refused with words. */
	private async attempt(
		p: Pending
	): Promise<{ r: 'sent'; id?: number } | { r: 'queued' } | { r: 'refused'; message: string }> {
		p.failed = false;
		if (connection.offline) {
			p.queued = true;
			return { r: 'queued' };
		}
		try {
			const res = p.picture
				? await this.postPicture(p as Pending & { picture: NonNullable<Pending['picture']> })
				: await this.post({
						op: 'post',
						body: p.body,
						...(p.replyTo ? { replyTo: p.replyTo } : {}),
						...(p.ref ? { ref: p.ref } : {}),
						...(p.alsoSend ? { alsoSend: true } : {}),
						...(p.extra ?? {})
					});
			if (res.ok) {
				const sent = (await res.json().catch(() => null)) as { id?: number } | null;
				p.queued = false;
				await this.load();
				this.discard(p.key);
				this.stopTyping();
				return { r: 'sent', ...(typeof sent?.id === 'number' ? { id: sent.id } : {}) };
			}
			return { r: 'refused', message: (await messageOf(res)) ?? 'That did not send. Try again.' };
		} catch {
			// No answer at all: hold it for the connection rather than lose it.
			p.queued = true;
			return { r: 'queued' };
		}
	}

	// ---------- actions on a message ----------

	/** One call on the JSON door that changes the room; the answer is null or calm words. */
	private async change(body: Record<string, unknown>): Promise<string | null> {
		try {
			const res = await this.post(body);
			if (res.ok) {
				await this.load();
				return null;
			}
			return (await messageOf(res)) ?? 'That did not work. Try again.';
		} catch {
			return 'That did not work. Check your connection and try again.';
		}
	}

	/** Vote for an option on a poll, or take the vote back (`option` null). */
	vote(id: number, option: number | null) {
		return this.change({ op: 'vote', id, option });
	}
	suggest(id: number, label: string) {
		return this.change({ op: 'suggest', id, label });
	}
	closePoll(id: number) {
		return this.change({ op: 'closepoll', id });
	}
	/** Yes, Maybe or No on an event card; Yes takes a place through the board's own path. */
	answer(id: number, answer: 'yes' | 'maybe' | 'no', choice?: string) {
		return this.change({ op: 'answer', id, answer, ...(choice ? { choice } : {}) });
	}
	/** The writer takes the link card off their own message. */
	unpreview(id: number) {
		return this.change({ op: 'unpreview', id });
	}

	/** A voice message's words, on request. "May be wrong"; never in a DM. */
	async transcript(
		file: string
	): Promise<{ ok: true; text: string } | { ok: false; message: string }> {
		try {
			const res = await this.post({ op: 'transcript', file });
			const d = (await res.json().catch(() => null)) as { text?: string; message?: string } | null;
			if (res.ok && typeof d?.text === 'string') {
				void this.load();
				return { ok: true, text: d.text };
			}
			return { ok: false, message: d?.message ?? 'The words are not available now.' };
		} catch {
			return { ok: false, message: 'That did not work. Check your connection and try again.' };
		}
	}

	async act(op: 'takedown' | 'hide' | 'unhide', id: number): Promise<string | null> {
		const res = await this.post({ op, id });
		if (res.ok) {
			await this.load();
			return null;
		}
		return (await messageOf(res)) ?? 'That did not work. Try again.';
	}

	/** Edit your own words in place (the same door as the Edit sheet: the hub keeps the earlier words). */
	async edit(id: number, body: string): Promise<string | null> {
		try {
			const res = await fetch('/my/chat/hub', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ op: 'edit', room: this.room, id, body })
			});
			if (res.ok) {
				await this.load();
				return null;
			}
			return (await messageOf(res)) ?? 'That did not work. Try again.';
		} catch {
			return 'That did not work. Check your connection and try again.';
		}
	}

	/** A leader copies a picture into the media library as a draft. The answer is words. */
	async movePicture(id: string): Promise<string> {
		try {
			const res = await this.post({ op: 'move', id });
			const message = await messageOf(res);
			if (res.ok) await this.load();
			return message ?? (res.ok ? 'Added to the media library.' : 'That did not work. Try again.');
		} catch {
			return 'That did not work. Check your connection and try again.';
		}
	}

	/** Report to the leaders. Nothing changes in the room; the answer is words for the person. */
	report(id: number, reason: string): Promise<ReportResult> {
		return sendReport(this.post({ op: 'report', id, reason }));
	}

	async setPin(id: number, on: boolean): Promise<string | null> {
		const res = await this.post({ op: 'pin', id, on });
		if (res.ok) {
			await this.load();
			return null;
		}
		return (await messageOf(res)) ?? 'That did not work. Try again.';
	}

	/** Toggle my reaction: shown at once, then settled by the hub's answer. */
	async toggleReaction(id: number, emoji: string): Promise<string | null> {
		const m = this.messages.find((x) => x.id === id);
		if (!m) return null;
		const list = (m.reactions ?? []).map((r) => ({ ...r, names: [...r.names] }));
		const at = list.findIndex((r) => r.emoji === emoji);
		const mine = at >= 0 && list[at].mine;
		const on = !mine;
		let next: Reaction[];
		if (on) {
			if (at >= 0) {
				list[at].count += 1;
				list[at].mine = true;
				list[at].names = [...list[at].names, this.me];
				next = list;
			} else {
				next = [...list, { emoji, count: 1, mine: true, names: [this.me] }];
			}
		} else {
			list[at].count -= 1;
			list[at].mine = false;
			list[at].names = list[at].names.filter((n) => n !== this.me);
			next = list.filter((r) => r.count > 0);
		}
		m.reactions = next;
		try {
			const res = await this.post({ op: 'react', id, emoji, on });
			await this.load();
			if (!res.ok) return (await messageOf(res)) ?? 'That reaction did not save.';
			return null;
		} catch {
			await this.load();
			return 'That reaction did not save. Check your connection.';
		}
	}
}
