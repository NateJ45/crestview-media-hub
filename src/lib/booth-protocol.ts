// The booth bridge's wire format (docs/REFERENCE.md "Booth bridge"). The bridge on the booth PC sends these
// small status messages over its signed WebSocket to the realtime sidecar, which forwards them to
// the hub (POST /api/booth). Both ends run every message through `parseBoothMessage`: anything
// that is not exactly one of these shapes is dropped, so nothing else (slide text, lyrics, audio,
// levels, names, addresses) can ride along. Pure and import-free: the sidecar bundles it too.

export const BOOTH_PRODUCTS = ['obs', 'propresenter', 'x32'] as const;
export type BoothProduct = (typeof BOOTH_PRODUCTS)[number];
export const isBoothProduct = (v: unknown): v is BoothProduct =>
	BOOTH_PRODUCTS.includes(v as BoothProduct);

/** OBS (obs-websocket 5): is it streaming or recording, and frames dropped since the stream began. */
export interface ObsStatus {
	type: 'obs.status';
	connected: boolean;
	streaming: boolean;
	recording: boolean;
	dropped: number;
}

/** ProPresenter 7: the title of the presentation on screen. Never a slide's words. */
export interface PpStatus {
	type: 'pp.status';
	connected: boolean;
	presentation: string;
}

/** The X32 desk: the scene last recalled, and whether the pastor's mic channel is muted. */
export interface X32Status {
	type: 'x32.status';
	connected: boolean;
	scene: string;
	pastorMic: 'on' | 'muted' | 'unknown';
}

export const OBS_EVENTS = [
	'stream-start',
	'stream-stop',
	'record-start',
	'record-stop',
	'drop'
] as const;
export type ObsEventKind = (typeof OBS_EVENTS)[number];

/** A moment on the stream's timeline. `n` is the frames dropped for `drop`, else 0. */
export interface ObsEvent {
	type: 'obs.event';
	event: ObsEventKind;
	n: number;
}

/** How many presentations a playlist message may name. */
export const PLAYLIST_ITEMS_MAX = 40;

/**
 * ProPresenter 7: the playlist loaded now, by its name and the titles of its presentations, so the
 * hub can compare them with the order of worship. Titles only: never a slide's words.
 */
export interface PpPlaylist {
	type: 'pp.playlist';
	connected: boolean;
	name: string;
	items: string[];
}

export type BoothStatus = ObsStatus | PpStatus | X32Status;
export type BoothMessage = BoothStatus | ObsEvent | PpPlaylist;

/** A title or scene name: printable, trimmed, at most this long. */
export const BOOTH_TEXT_MAX = 80;
/** One frame on the bridge socket, in bytes. Anything longer is refused unread. */
export const BOOTH_FRAME_MAX = 2048;

const KEYS: Record<BoothMessage['type'], readonly string[]> = {
	'obs.status': ['type', 'connected', 'streaming', 'recording', 'dropped'],
	'pp.status': ['type', 'connected', 'presentation'],
	'x32.status': ['type', 'connected', 'scene', 'pastorMic'],
	'pp.playlist': ['type', 'connected', 'name', 'items'],
	'obs.event': ['type', 'event', 'n']
};

export function productOf(m: BoothMessage): BoothProduct {
	return m.type.startsWith('pp.') ? 'propresenter' : m.type.startsWith('x32.') ? 'x32' : 'obs';
}

const bool = (v: unknown): v is boolean => typeof v === 'boolean';
const count = (v: unknown): v is number =>
	typeof v === 'number' && Number.isSafeInteger(v) && v >= 0 && v < 1e9;

/** Printable text, trimmed, or null when it is not a string or is too long. */
function text(v: unknown): string | null {
	if (typeof v !== 'string') return null;
	// eslint-disable-next-line no-control-regex
	if (/[\u0000-\u001f\u007f]/.test(v)) return null;
	const t = v.trim();
	return t.length <= BOOTH_TEXT_MAX ? t : null;
}

/** The message if it is exactly one of the shapes above (no extra keys), else null. */
export function parseBoothMessage(raw: unknown): BoothMessage | null {
	if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
	const o = raw as Record<string, unknown>;
	const type = o.type as BoothMessage['type'];
	const keys = KEYS[type];
	if (!keys || typeof type !== 'string') return null;
	const own = Object.keys(o);
	if (own.length !== keys.length || own.some((k) => !keys.includes(k))) return null;
	switch (type) {
		case 'obs.status':
			if (!bool(o.connected) || !bool(o.streaming) || !bool(o.recording) || !count(o.dropped))
				return null;
			return {
				type,
				connected: o.connected,
				streaming: o.streaming,
				recording: o.recording,
				dropped: o.dropped
			};
		case 'pp.status': {
			const presentation = text(o.presentation);
			if (!bool(o.connected) || presentation === null) return null;
			return { type, connected: o.connected, presentation };
		}
		case 'pp.playlist': {
			const name = text(o.name);
			if (!bool(o.connected) || name === null || !Array.isArray(o.items)) return null;
			if (o.items.length > PLAYLIST_ITEMS_MAX) return null;
			const items: string[] = [];
			for (const it of o.items) {
				const t = text(it);
				if (t === null) return null;
				items.push(t);
			}
			return { type, connected: o.connected, name, items };
		}
		case 'x32.status': {
			const scene = text(o.scene);
			const mic = o.pastorMic;
			if (!bool(o.connected) || scene === null) return null;
			if (mic !== 'on' && mic !== 'muted' && mic !== 'unknown') return null;
			return { type, connected: o.connected, scene, pastorMic: mic };
		}
		case 'obs.event':
			if (!OBS_EVENTS.includes(o.event as ObsEventKind) || !count(o.n)) return null;
			return { type, event: o.event as ObsEventKind, n: o.event === 'drop' ? o.n : 0 };
	}
	return null;
}

/** The sidecar passes an unchanged status on at most this often (the "last heard from" beat). */
export const BOOTH_BEAT_MS = 60_000;

/** Whether the sidecar passes this message on, given the last one of its type it did. */
export function shouldForward(
	m: BoothMessage,
	last: { json: string; at: number } | undefined,
	now: number
): boolean {
	if (m.type === 'obs.event' || !last) return true;
	return last.json !== JSON.stringify(m) || now - last.at >= BOOTH_BEAT_MS;
}

/** A frame's JSON text to a message, or null (too long, not JSON, or not a known shape). */
export function parseBoothFrame(frame: unknown): BoothMessage | null {
	if (typeof frame !== 'string' || frame.length > BOOTH_FRAME_MAX) return null;
	try {
		return parseBoothMessage(JSON.parse(frame));
	} catch {
		return null;
	}
}

// ---- The one thing the hub may tell the booth: a stage message (CHAT-NEXT-PLAN section 7) ----
// Nathan approved this single write on 2026-12-05. A leader or the live run's caller sends short
// plain text to ProPresenter's stage display, and clears it. The command goes hub, sidecar
// (BoothRoom), bridge, and is signed with the bridge secret (HMAC-SHA256) so the bridge accepts
// only what the sidecar sent, only for a minute, and only once. The bridge also refuses it unless
// the booth PC's own config allows it. Nothing else on the booth is ever commanded.

export const STAGE_OPS = ['stage', 'stage-clear'] as const;
export type StageOp = (typeof STAGE_OPS)[number];
export const STAGE_TEXT_MAX = 120;
/** A command older than this (milliseconds) is ignored by the bridge. */
export const COMMAND_MAX_AGE_MS = 60_000;

export interface BoothCommand {
	type: 'cmd';
	op: StageOp;
	id: string;
	text: string;
	at: number;
	sig: string;
}

const ID_RE = /^[A-Za-z0-9_-]{6,40}$/;

/** Stage text: one printable line, trimmed, 1 to STAGE_TEXT_MAX characters; '' only for clear. */
export function cleanStageText(v: unknown): string | null {
	if (typeof v !== 'string') return null;
	// eslint-disable-next-line no-control-regex
	if (/[\u0000-\u001f\u007f]/.test(v)) return null;
	const t = v.trim().replace(/\s+/g, ' ');
	return t.length >= 1 && t.length <= STAGE_TEXT_MAX ? t : null;
}

const hex = (buf: ArrayBuffer): string =>
	[...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');

/** The signed text: every field that matters, in a fixed order. */
export const commandPayload = (c: Pick<BoothCommand, 'op' | 'id' | 'text' | 'at'>): string =>
	`cmd|${c.op}|${c.id}|${c.at}|${c.text}`;

async function hmac(secret: string, data: string): Promise<string> {
	const enc = new TextEncoder();
	const key = await crypto.subtle.importKey(
		'raw',
		enc.encode(secret),
		{ name: 'HMAC', hash: 'SHA-256' },
		false,
		['sign']
	);
	return hex(await crypto.subtle.sign('HMAC', key, enc.encode(data)));
}

/** A signed command, or null when the id or text is not acceptable. */
export async function signCommand(
	secret: string,
	op: StageOp,
	id: string,
	text: string,
	at: number
): Promise<BoothCommand | null> {
	if (!secret || !STAGE_OPS.includes(op) || !ID_RE.test(id)) return null;
	const clean = op === 'stage' ? cleanStageText(text) : '';
	if (clean === null) return null;
	const c = { op, id, text: clean, at };
	return { type: 'cmd', ...c, sig: await hmac(secret, commandPayload(c)) };
}

/** The command if it has exactly these keys, a good shape and a matching signature, else null. */
export async function verifyCommand(
	secret: string,
	raw: unknown,
	now: number
): Promise<BoothCommand | null> {
	if (!secret || !raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
	const o = raw as Record<string, unknown>;
	const keys = ['type', 'op', 'id', 'text', 'at', 'sig'];
	const own = Object.keys(o);
	if (own.length !== keys.length || own.some((k) => !keys.includes(k))) return null;
	if (o.type !== 'cmd' || !STAGE_OPS.includes(o.op as StageOp)) return null;
	if (typeof o.id !== 'string' || !ID_RE.test(o.id)) return null;
	if (typeof o.at !== 'number' || !Number.isSafeInteger(o.at)) return null;
	if (Math.abs(now - o.at) > COMMAND_MAX_AGE_MS) return null;
	if (typeof o.sig !== 'string' || typeof o.text !== 'string') return null;
	if (o.op === 'stage-clear' ? o.text !== '' : cleanStageText(o.text) !== o.text) return null;
	const want = await hmac(secret, commandPayload(o as unknown as BoothCommand));
	let diff = want.length ^ o.sig.length;
	for (let i = 0; i < want.length; i++) diff |= want.charCodeAt(i) ^ (o.sig.charCodeAt(i) || 0);
	return diff === 0 ? (o as unknown as BoothCommand) : null;
}
