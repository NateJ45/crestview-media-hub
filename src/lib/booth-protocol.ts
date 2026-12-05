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

export type BoothStatus = ObsStatus | PpStatus | X32Status;
export type BoothMessage = BoothStatus | ObsEvent;

/** A title or scene name: printable, trimmed, at most this long. */
export const BOOTH_TEXT_MAX = 80;
/** One frame on the bridge socket, in bytes. Anything longer is refused unread. */
export const BOOTH_FRAME_MAX = 2048;

const KEYS: Record<BoothMessage['type'], readonly string[]> = {
	'obs.status': ['type', 'connected', 'streaming', 'recording', 'dropped'],
	'pp.status': ['type', 'connected', 'presentation'],
	'x32.status': ['type', 'connected', 'scene', 'pastorMic'],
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
