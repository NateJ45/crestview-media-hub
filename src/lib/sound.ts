// Optional interface sounds (docs/DESIGN.md "Console feel"): a soft tick, a confirm and a "station
// ready" note, OFF unless the person turns them on in their menu. They are made on the spot with
// the Web Audio API from plain sine tones: no audio files, and nothing that imitates any film or
// TV sound. Stored like Appearance and Text size, in a readable `sound` cookie (no secret in it).
// Silent on the server, before the person has touched the page (browsers refuse to start audio
// without a gesture) and wherever Web Audio is missing.
export const SOUND_COOKIE = 'sound';
export const SOUND_MAX_AGE = 60 * 60 * 24 * 365;

export type SoundName = 'tick' | 'confirm' | 'ready';

/** Strict: only `on` counts. */
export function parseSound(raw: string | null | undefined): boolean {
	return raw === 'on';
}

/** Reads the choice out of a `Cookie:` header or `document.cookie` string. */
export function soundFromCookie(header: string | null | undefined): boolean {
	if (!header) return false;
	for (const part of header.split(/;\s*/)) {
		const eq = part.indexOf('=');
		if (eq > 0 && part.slice(0, eq) === SOUND_COOKIE) return parseSound(part.slice(eq + 1));
	}
	return false;
}

export function soundEnabled(): boolean {
	return typeof document !== 'undefined' && soundFromCookie(document.cookie);
}

export function setSoundEnabled(on: boolean): void {
	try {
		document.cookie = on
			? `${SOUND_COOKIE}=on; Max-Age=${SOUND_MAX_AGE}; Path=/; SameSite=Lax`
			: `${SOUND_COOKIE}=; Max-Age=0; Path=/; SameSite=Lax`;
	} catch {
		/* cookies blocked: the switch just does not stick */
	}
}

/** Notes as [frequency in Hz, start in seconds, length in seconds, peak gain]. */
export const TONES: Record<SoundName, readonly (readonly [number, number, number, number])[]> = {
	// One short, dry click-tone.
	tick: [[1320, 0, 0.04, 0.05]],
	// One round note with a quiet octave above it.
	confirm: [
		[587, 0, 0.14, 0.07],
		[1175, 0, 0.1, 0.02]
	],
	// A gentle falling then rising three-note figure, a little longer than the others.
	ready: [
		[523, 0, 0.1, 0.06],
		[392, 0.1, 0.1, 0.06],
		[659, 0.2, 0.22, 0.07]
	]
};

let ctx: AudioContext | null = null;

/** Play one of the three sounds if the person has them on. Safe to call anywhere on the client. */
export function playSound(name: SoundName): void {
	if (!soundEnabled()) return;
	try {
		const AC =
			window.AudioContext ??
			(window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
		if (!AC) return;
		ctx ??= new AC();
		if (ctx.state === 'suspended') void ctx.resume();
		const t0 = ctx.currentTime + 0.01;
		for (const [freq, at, len, peak] of TONES[name]) {
			const osc = ctx.createOscillator();
			const gain = ctx.createGain();
			osc.type = 'sine';
			osc.frequency.value = freq;
			gain.gain.setValueAtTime(0.0001, t0 + at);
			gain.gain.exponentialRampToValueAtTime(peak, t0 + at + 0.01);
			gain.gain.exponentialRampToValueAtTime(0.0001, t0 + at + len);
			osc.connect(gain).connect(ctx.destination);
			osc.start(t0 + at);
			osc.stop(t0 + at + len + 0.02);
		}
	} catch {
		/* no audio: silence is fine */
	}
}
