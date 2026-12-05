// The booth side of live captions: turn microphone samples into small 16 kHz mono WAV pieces,
// and skip silent ones. Pure functions plus one capture starter that touches the browser.
// Nothing is kept: a piece is posted and dropped (docs/CAPTIONS-PLAN.md).

export const TARGET_RATE = 16_000;
/** Seconds of speech in one piece. */
export const PIECE_SECONDS = 6;
/** Below this loudness (root mean square, 0 to 1) a piece is silence and is not sent. */
export const SILENCE_RMS = 0.006;

/** Average-downsample mono samples to `to` Hz (returns the input when it is already there). */
export function downsample(input: Float32Array, from: number, to = TARGET_RATE): Float32Array {
	if (to >= from) return input;
	const ratio = from / to;
	const out = new Float32Array(Math.floor(input.length / ratio));
	for (let i = 0; i < out.length; i++) {
		const start = Math.floor(i * ratio);
		const end = Math.min(input.length, Math.floor((i + 1) * ratio));
		let sum = 0;
		for (let j = start; j < end; j++) sum += input[j];
		out[i] = end > start ? sum / (end - start) : 0;
	}
	return out;
}

export function rms(samples: Float32Array): number {
	if (!samples.length) return 0;
	let sum = 0;
	for (const s of samples) sum += s * s;
	return Math.sqrt(sum / samples.length);
}

/** 16-bit mono PCM WAV. */
export function encodeWav(samples: Float32Array, rate = TARGET_RATE): Uint8Array {
	const bytes = new Uint8Array(44 + samples.length * 2);
	const v = new DataView(bytes.buffer);
	const text = (at: number, s: string) => {
		for (let i = 0; i < s.length; i++) v.setUint8(at + i, s.charCodeAt(i));
	};
	text(0, 'RIFF');
	v.setUint32(4, 36 + samples.length * 2, true);
	text(8, 'WAVE');
	text(12, 'fmt ');
	v.setUint32(16, 16, true);
	v.setUint16(20, 1, true); // PCM
	v.setUint16(22, 1, true); // mono
	v.setUint32(24, rate, true);
	v.setUint32(28, rate * 2, true);
	v.setUint16(32, 2, true);
	v.setUint16(34, 16, true);
	text(36, 'data');
	v.setUint32(40, samples.length * 2, true);
	for (let i = 0; i < samples.length; i++) {
		const s = Math.max(-1, Math.min(1, samples[i]));
		v.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
	}
	return bytes;
}

/** The WAV for one piece, or null when it is silence. */
export function pieceFor(samples: Float32Array, rate: number): Uint8Array | null {
	const mono = downsample(samples, rate);
	if (rms(mono) < SILENCE_RMS) return null;
	return encodeWav(mono, Math.min(rate, TARGET_RATE));
}

export interface Capture {
	stop(): void;
}

/**
 * Open the chosen input and call `onPiece` with a WAV about every PIECE_SECONDS, and `onLevel`
 * (0 to 1) a few times a second for the meter. Browser only.
 */
export async function startCapture(
	deviceId: string | null,
	onPiece: (wav: Uint8Array) => void,
	onLevel: (level: number) => void
): Promise<Capture> {
	const stream = await navigator.mediaDevices.getUserMedia({
		audio: {
			deviceId: deviceId ? { exact: deviceId } : undefined,
			channelCount: 1,
			// A desk feed is already clean: keep the browser's voice processing off.
			echoCancellation: false,
			noiseSuppression: false,
			autoGainControl: false
		}
	});
	const ctx = new AudioContext();
	const source = ctx.createMediaStreamSource(stream);
	const node = ctx.createScriptProcessor(4096, 1, 1);
	const mute = ctx.createGain();
	mute.gain.value = 0;
	let held: Float32Array[] = [];
	let count = 0;
	const need = Math.floor(ctx.sampleRate * PIECE_SECONDS);
	node.onaudioprocess = (e) => {
		const data = new Float32Array(e.inputBuffer.getChannelData(0));
		onLevel(Math.min(1, rms(data) * 6));
		held.push(data);
		count += data.length;
		if (count >= need) {
			const all = new Float32Array(count);
			let at = 0;
			for (const h of held) {
				all.set(h, at);
				at += h.length;
			}
			held = [];
			count = 0;
			const wav = pieceFor(all, ctx.sampleRate);
			if (wav) onPiece(wav);
		}
	};
	source.connect(node);
	node.connect(mute);
	mute.connect(ctx.destination);
	return {
		stop() {
			node.onaudioprocess = null;
			source.disconnect();
			node.disconnect();
			for (const t of stream.getTracks()) t.stop();
			void ctx.close();
			onLevel(0);
		}
	};
}
