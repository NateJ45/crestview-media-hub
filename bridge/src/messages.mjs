// The messages the bridge sends, built in one place so each has exactly the keys the hub accepts
// (src/lib/booth-protocol.ts; the hub's booth-bridge.spec.ts runs these through its parser).
// Titles and scene names are cut to 80 printable characters. Nothing else ever goes out:
// never slide words, lyrics, audio, levels, names or the booth's addresses.

export const TEXT_MAX = 80;

/**
 * Printable, trimmed, at most TEXT_MAX characters.
 * @param {unknown} v
 */
export function cleanText(v) {
	if (typeof v !== 'string') return '';
	// eslint-disable-next-line no-control-regex
	return v
		.replace(/[\u0000-\u001f\u007f]/g, ' ')
		.trim()
		.slice(0, TEXT_MAX)
		.trim();
}

/** @param {unknown} n */
const count = (n) =>
	typeof n === 'number' && Number.isSafeInteger(n) && n > 0 ? Math.min(n, 999_999_999) : 0;

/** @param {{ connected: boolean, streaming: boolean, recording: boolean, dropped: number }} s */
export const obsStatus = ({ connected, streaming, recording, dropped }) => ({
	type: 'obs.status',
	connected: !!connected,
	streaming: !!connected && !!streaming,
	recording: !!connected && !!recording,
	dropped: connected ? count(dropped) : 0
});

/**
 * @param {'stream-start'|'stream-stop'|'record-start'|'record-stop'|'drop'} event
 * @param {number} [n]
 */
export const obsEvent = (event, n = 0) => ({
	type: 'obs.event',
	event,
	n: event === 'drop' ? count(n) : 0
});

/** @param {{ connected: boolean, presentation: string }} s */
export const ppStatus = ({ connected, presentation }) => ({
	type: 'pp.status',
	connected: !!connected,
	presentation: connected ? cleanText(presentation) : ''
});

/** @param {{connected: boolean, scene?: string, pastorMic?: 'on'|'muted'|'unknown'}} s */
export const x32Status = ({ connected, scene, pastorMic }) => ({
	type: 'x32.status',
	connected: !!connected,
	scene: connected ? cleanText(scene) : '',
	pastorMic: connected && (pastorMic === 'on' || pastorMic === 'muted') ? pastorMic : 'unknown'
});

/** Up to this many presentation titles in a playlist message. */
export const PLAYLIST_MAX = 40;

/** @param {{ connected: boolean, name?: string, items?: string[] }} s  Titles only, never slide words. */
export const ppPlaylist = ({ connected, name, items }) => ({
	type: 'pp.playlist',
	connected: !!connected,
	name: connected ? cleanText(name) : '',
	items: connected
		? (Array.isArray(items) ? items : []).map(cleanText).filter(Boolean).slice(0, PLAYLIST_MAX)
		: []
});
