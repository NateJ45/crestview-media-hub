// Voice rooms in chat, the pure parts (docs/REFERENCE.md "Team chat", "Voice"; DESIGN.md "Chat"). The browser
// client (`voice-client.svelte.ts`) and the screens use these; tests check them without a browser.

/** A participant as the page sees them: an opaque id and a first name. */
export interface VoicePerson {
	id: string;
	name: string;
	muted: boolean;
	me: boolean;
}

/** Sunday crew rooms default to push to talk; team rooms and Leaders to an open mic. */
export const pushToTalkByDefault = (roomId: string): boolean => roomId.startsWith('sunday:');

/** Does this room use push to talk for this person? Open mic in crew rooms is their own choice. */
export const usesPushToTalk = (roomId: string, openMicInCrew: boolean): boolean =>
	pushToTalkByDefault(roomId) && !openMicInCrew;

/** Words for the connection, from round trip (seconds) and the share of audio packets lost. */
export type Quality = 'Connecting' | 'Good' | 'Fair' | 'Weak' | 'Reconnecting';
export function qualityWord(rtt: number | null, lossShare: number | null): Quality {
	if (rtt === null) return 'Connecting';
	const loss = lossShare ?? 0;
	if (rtt > 0.4 || loss > 0.08) return 'Weak';
	if (rtt > 0.2 || loss > 0.02) return 'Fair';
	return 'Good';
}

/** Input sensitivity is 0 to 100 on the settings slider; a level (0 to 1, RMS) above this speaks. */
export const DEFAULT_SENSITIVITY = 50;
export function speakingThreshold(sensitivity: number): number {
	const s = Math.min(
		100,
		Math.max(0, Number.isFinite(sensitivity) ? sensitivity : DEFAULT_SENSITIVITY)
	);
	// 100 (most sensitive) hears a whisper at 0.005; 0 needs 0.1.
	return 0.1 - (s / 100) * 0.095;
}

/** Root mean square of one analyser frame (time domain, bytes centred on 128). */
export function rms(frame: ArrayLike<number>): number {
	if (!frame.length) return 0;
	let sum = 0;
	for (let i = 0; i < frame.length; i++) {
		const x = (frame[i] - 128) / 128;
		sum += x * x;
	}
	return Math.sqrt(sum / frame.length);
}

/** Is focus in somewhere that takes typing? Then the talk key types instead of talking. */
export function typingIn(el: Element | null): boolean {
	if (!el) return false;
	const tag = el.tagName;
	if (tag === 'TEXTAREA' || tag === 'SELECT') return true;
	if (tag === 'INPUT') {
		const type = (el as HTMLInputElement).type;
		return !['button', 'checkbox', 'radio', 'range', 'submit', 'reset', 'color', 'file'].includes(
			type
		);
	}
	return (el as HTMLElement).isContentEditable === true;
}

/** Who to ask the hub for (not me, not already here) and whose sound to stop (gone). */
export function callChanges(
	people: VoicePerson[],
	have: Map<string, string>
): { want: string[]; gone: { id: string; mid: string }[] } {
	const now = new Set(people.filter((p) => !p.me).map((p) => p.id));
	const want = [...now].filter((id) => !have.has(id));
	const gone = [...have.entries()].filter(([id]) => !now.has(id)).map(([id, mid]) => ({ id, mid }));
	return { want, gone };
}

/** Settings that belong to a device (kept in this browser only): mics, speakers, key, sensitivity. */
export interface DeviceVoicePrefs {
	input: string;
	output: string;
	sensitivity: number;
	/** KeyboardEvent.code for push to talk. */
	key: string;
}
export const DEVICE_PREFS_KEY = 'cv-voice-device';
export const DEFAULT_DEVICE_PREFS: DeviceVoicePrefs = {
	input: '',
	output: '',
	sensitivity: DEFAULT_SENSITIVITY,
	key: 'Space'
};

/** A stored copy over the defaults, field by field. */
export function readDevicePrefs(raw: string | null): DeviceVoicePrefs {
	let m: Record<string, unknown> = {};
	try {
		const v = raw ? JSON.parse(raw) : null;
		if (v && typeof v === 'object' && !Array.isArray(v)) m = v;
	} catch {
		// A broken copy is the defaults.
	}
	const str = (v: unknown, d: string) => (typeof v === 'string' && v.length <= 200 ? v : d);
	const sens = Number(m.sensitivity);
	return {
		input: str(m.input, ''),
		output: str(m.output, ''),
		sensitivity: Number.isFinite(sens)
			? Math.min(100, Math.max(0, Math.round(sens)))
			: DEFAULT_SENSITIVITY,
		key: typeof m.key === 'string' && /^[A-Za-z0-9]{1,24}$/.test(m.key) ? m.key : 'Space'
	};
}

/** "Space", "KeyT" -> "T", "Backquote" -> "Backquote": the key's name for the screen. */
export function keyLabel(code: string): string {
	if (code === 'Space') return 'Space';
	const k = /^Key([A-Z])$/.exec(code);
	if (k) return k[1];
	const d = /^Digit([0-9])$/.exec(code);
	if (d) return d[1];
	return code;
}

/** Up to this many people the call view is all tiles; past it, a stage (Speaking, then Listening). */
export const STAGE_TILES = 8;
/** On a stage, someone stays in the Speaking row this long after they last spoke. */
export const SPOKE_WINDOW_MS = 8000;
/** The rail lists this many people under a room, then "N more listening". */
export const RAIL_PEOPLE = 6;

/**
 * Split a call for the stage view: tiles for everyone while small; past `STAGE_TILES`, whoever
 * spoke in the last `SPOKE_WINDOW_MS` (at most `STAGE_TILES`, in call order) as tiles, the rest
 * listening. Pure: the page passes when each person last spoke.
 */
export function stageSplit<T extends { id: string }>(
	people: T[],
	lastSpoke: Record<string, number>,
	now: number
): { stage: boolean; speaking: T[]; listening: T[] } {
	if (people.length <= STAGE_TILES) return { stage: false, speaking: people, listening: [] };
	const recent = (p: T) => now - (lastSpoke[p.id] ?? -Infinity) <= SPOKE_WINDOW_MS;
	const speaking = people.filter(recent).slice(0, STAGE_TILES);
	const shown = new Set(speaking.map((p) => p.id));
	return { stage: true, speaking, listening: people.filter((p) => !shown.has(p.id)) };
}
