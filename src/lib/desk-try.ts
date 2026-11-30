// The sound desk trainer's Try it mode (DESIGN.md "Sound desk trainer"): the maths behind three
// practice controls, a gain knob with a meter, a four-band EQ and a fader. Pure and deterministic,
// so the page and the tests agree. No audio: the meter and the curve are drawn from these numbers.
// The ranges follow the desk's published spec (preamp gain -12 to +60 dB, EQ gain +/-15 dB, fader
// off to +10 dB with unity three quarters of the way up); the words are our own.

export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Evenly spaced stops from `from` to `to` (inclusive). */
export function stops(from: number, to: number, step: number): number[] {
	const out: number[] = [];
	const n = Math.round((to - from) / step);
	for (let i = 0; i <= n; i++) out.push(Math.round((from + i * step) * 1000) / 1000);
	return out;
}

/** The index of the stop nearest to `v` (first one on a tie). */
export function nearestIndex(list: readonly number[], v: number): number {
	let best = 0;
	for (let i = 1; i < list.length; i++) {
		if (Math.abs(list[i] - v) < Math.abs(list[best] - v)) best = i;
	}
	return best;
}

// ---- Gain and the meter -------------------------------------------------------------------

export const GAIN_MIN = -12;
export const GAIN_MAX = 60;
export const GAIN_STOPS = stops(GAIN_MIN, GAIN_MAX, 1);
/** The practice meter's floor in dBFS; 0 is the top light. */
export const METER_FLOOR = -60;
/** Below this the loudest moments are too quiet. */
export const QUIET_BELOW = -24;
/** Above this the loudest moments are too close to the top light. */
export const HOT_ABOVE = -6;
/** How far below the loudest moments the voice sits most of the time. */
export const BODY_BELOW_PEAK = 12;

export interface GainSource {
	id: string;
	label: string;
	/** One word for the picker. */
	short: string;
	/** Loudest moments in dBFS with the gain at 0 dB. */
	peak: number;
}

export const GAIN_SOURCES: readonly GainSource[] = [
	{ id: 'pastor', label: 'The pastor at the pulpit', short: 'Pastor', peak: -48 },
	{ id: 'reader', label: 'A soft-spoken reader', short: 'Reader', peak: -56 },
	{ id: 'singer', label: 'A singer in full voice', short: 'Singer', peak: -34 }
];

export type GainZone = 'quiet' | 'healthy' | 'hot';

export interface GainReading {
	/** Loudest moments in dBFS, never above 0. */
	peak: number;
	/** Most of the time, in dBFS. */
	body: number;
	zone: GainZone;
	/** The signal would go past the top light. */
	clipping: boolean;
	word: string;
	advice: string;
}

export function gainZone(peak: number): GainZone {
	if (peak < QUIET_BELOW) return 'quiet';
	if (peak <= HOT_ABOVE) return 'healthy';
	return 'hot';
}

export function gainReading(sourcePeak: number, gain: number): GainReading {
	const raw = sourcePeak + gain;
	const peak = Math.min(0, raw);
	const zone = gainZone(peak);
	const clipping = raw >= 0;
	const words: Record<GainZone, [string, string]> = {
		quiet: ['Too quiet', 'Turn the gain up until the loudest moments light most of the meter.'],
		healthy: ['Healthy', 'Leave the gain here, and use the fader for how loud it is in the mix.'],
		hot: clipping
			? ['Clipping', 'The top light is on, so the sound is breaking up. Turn the gain down.']
			: ['Too hot', 'Nearly at the top light. Turn the gain down a little to leave room.']
	};
	const [word, advice] = words[zone];
	return {
		peak,
		body: Math.max(METER_FLOOR, peak - BODY_BELOW_PEAK),
		zone,
		clipping,
		word,
		advice
	};
}

/** The gain range (dB) that reads Healthy for a source, clamped to the knob. */
export function healthyGain(sourcePeak: number): [number, number] {
	return [
		clamp(QUIET_BELOW - sourcePeak, GAIN_MIN, GAIN_MAX),
		clamp(HOT_ABOVE - sourcePeak, GAIN_MIN, GAIN_MAX)
	];
}

/** 0 at the meter's floor, 1 at the top light. */
export const meterFraction = (db: number) =>
	(clamp(db, METER_FLOOR, 0) - METER_FLOOR) / -METER_FLOOR;

// ---- EQ -----------------------------------------------------------------------------------

export const SAMPLE_RATE = 48000;
export const EQ_FREQ_MIN = 20;
export const EQ_FREQ_MAX = 20000;
export const EQ_GAIN_LIMIT = 15;
/** How far the curve's drawing reaches up and down, in dB. */
export const EQ_DRAW_RANGE = 18;

export interface EqBand {
	/** Centre frequency, Hz. */
	freq: number;
	/** dB, minus is a cut. */
	gain: number;
	/** Q: bigger is narrower. */
	q: number;
}

export const EQ_BAND_NAMES = ['Low', 'Low mid', 'High mid', 'High'] as const;

export const EQ_START: readonly EqBand[] = [
	{ freq: 100, gain: 0, q: 1 },
	{ freq: 400, gain: 0, q: 1.4 },
	{ freq: 2600, gain: 0, q: 1.4 },
	{ freq: 10000, gain: 0, q: 1 }
];

/** A number to two significant figures, so a sixth-octave stop reads like a dial marking. */
const twoFigures = (v: number) => {
	const p = 10 ** (Math.floor(Math.log10(v)) - 1);
	return Math.round(v / p) * p;
};

/** Sixth-octave steps from 20 Hz to 20 kHz. */
export const FREQ_STOPS: readonly number[] = (() => {
	const out: number[] = [];
	for (let k = 0; ; k++) {
		const f = EQ_FREQ_MIN * 2 ** (k / 6);
		if (f > EQ_FREQ_MAX * 1.001) break;
		out.push(twoFigures(f));
	}
	if (out[out.length - 1] !== EQ_FREQ_MAX) out.push(EQ_FREQ_MAX);
	return out;
})();
export const EQ_GAIN_STOPS = stops(-EQ_GAIN_LIMIT, EQ_GAIN_LIMIT, 0.5);
export const Q_STOPS: readonly number[] = [0.3, 0.5, 0.7, 1, 1.4, 2, 3, 4.5, 6, 10];

/**
 * One peaking band's effect at `f`, in dB: the standard "audio EQ cookbook" peaking filter,
 * evaluated on the unit circle. Bands in a row add in dB.
 */
export function peakingDb(f: number, band: EqBand, fs = SAMPLE_RATE): number {
	if (band.gain === 0) return 0;
	const A = 10 ** (band.gain / 40);
	const w0 = (2 * Math.PI * band.freq) / fs;
	const alpha = Math.sin(w0) / (2 * band.q);
	const cw = Math.cos(w0);
	const b0 = 1 + alpha * A;
	const b1 = -2 * cw;
	const b2 = 1 - alpha * A;
	const a0 = 1 + alpha / A;
	const a1 = -2 * cw;
	const a2 = 1 - alpha / A;
	const w = (2 * Math.PI * f) / fs;
	const c1 = Math.cos(w);
	const s1 = Math.sin(w);
	const c2 = Math.cos(2 * w);
	const s2 = Math.sin(2 * w);
	const nr = b0 + b1 * c1 + b2 * c2;
	const ni = -(b1 * s1 + b2 * s2);
	const dr = a0 + a1 * c1 + a2 * c2;
	const di = -(a1 * s1 + a2 * s2);
	return 10 * Math.log10((nr * nr + ni * ni) / (dr * dr + di * di));
}

export const eqDb = (f: number, bands: readonly EqBand[]) =>
	bands.reduce((sum, b) => sum + peakingDb(f, b), 0);

export interface Region {
	id: string;
	/** Below this frequency, Hz. */
	upTo: number;
	/** The plain word for this part of the sound. */
	name: string;
	/** What a cut here does. */
	cut: string;
	/** What a boost here does. */
	boost: string;
}

export const REGIONS: readonly Region[] = [
	{
		id: 'rumble',
		upTo: 100,
		name: 'rumble',
		cut: 'less rumble and thump',
		boost: 'more rumble and boom'
	},
	{ id: 'warmth', upTo: 250, name: 'warmth', cut: 'thinner', boost: 'warmer, then boomy' },
	{ id: 'muddy', upTo: 500, name: 'muddy', cut: 'less muddy and clearer', boost: 'muddier' },
	{
		id: 'boxy',
		upTo: 1000,
		name: 'boxy',
		cut: 'less boxy',
		boost: 'boxier, like talking into a box'
	},
	{ id: 'nasal', upTo: 2500, name: 'nasal', cut: 'less nasal', boost: 'more nasal and honky' },
	{
		id: 'harsh',
		upTo: 6000,
		name: 'harsh',
		cut: 'softer and less harsh',
		boost: 'clearer words, then harsh'
	},
	{
		id: 'bright',
		upTo: 12000,
		name: 'bright',
		cut: 'less hiss and sizzle',
		boost: 'brighter, then sizzly'
	},
	{ id: 'airy', upTo: Infinity, name: 'airy', cut: 'duller', boost: 'more air and breath' }
];

export const regionFor = (f: number): Region =>
	REGIONS.find((r) => f < r.upTo) ?? REGIONS[REGIONS.length - 1];

export function formatHz(f: number): string {
	if (f < 1000) return `${Math.round(f)} Hz`;
	const k = Math.round(f / 100) / 10;
	return `${k} kHz`;
}

export const widthWord = (q: number) => (q < 0.7 ? 'wide' : q <= 2 ? 'medium' : 'narrow');

export const formatGainDb = (db: number) =>
	db === 0 ? '0 dB' : `${db > 0 ? '+' : '−'}${Math.abs(db)} dB`;

/** One plain sentence for a band. */
export function bandSummary(band: EqBand): string {
	if (band.gain === 0) return 'Flat: this band changes nothing.';
	const r = regionFor(band.freq);
	const what = band.gain < 0 ? 'Cuts' : 'Boosts';
	const result = band.gain < 0 ? r.cut : r.boost;
	return `${what} ${Math.abs(band.gain)} dB around ${formatHz(band.freq)} (${r.name}), ${widthWord(band.q)}: ${result}.`;
}

/** Boosts over this many dB earn the "cut before you boost" nudge. */
export const BIG_BOOST = 3;

export function boostAdvice(bands: readonly EqBand[]): string | null {
	const big = bands.filter((b) => b.gain > BIG_BOOST).length;
	if (!big) return null;
	return 'That is a big boost. First try cutting what is in the way, such as a muddy or boxy band, then boost only if it still needs it.';
}

/** x (0..width) for a frequency on a log scale. */
export const xForFreq = (f: number, width: number) =>
	(Math.log10(clamp(f, EQ_FREQ_MIN, EQ_FREQ_MAX) / EQ_FREQ_MIN) /
		Math.log10(EQ_FREQ_MAX / EQ_FREQ_MIN)) *
	width;

/** y (0 at the top) for a dB value, 0 dB in the middle. */
export const yForDb = (db: number, height: number, range = EQ_DRAW_RANGE) =>
	(0.5 - clamp(db, -range, range) / (2 * range)) * height;

/** The whole EQ's curve as SVG path data. */
export function curvePath(
	bands: readonly EqBand[],
	width: number,
	height: number,
	points = 120
): string {
	const parts: string[] = [];
	for (let i = 0; i <= points; i++) {
		const f = EQ_FREQ_MIN * (EQ_FREQ_MAX / EQ_FREQ_MIN) ** (i / points);
		const x = xForFreq(f, width);
		const y = yForDb(eqDb(f, bands), height);
		parts.push(`${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`);
	}
	return parts.join(' ');
}

// ---- Fader --------------------------------------------------------------------------------

/** Position of unity (0 dB) on the fader's travel. */
export const UNITY_POS = 0.75;
export const FADER_MAX_DB = 10;
/** Fader stops: one per hundredth of the travel, so unity is stop 75. */
export const FADER_STOPS = stops(0, 1, 0.01);
export const UNITY_STOP = Math.round(UNITY_POS * 100);

/**
 * dB for a fader position (0 bottom, 1 top). Four straight pieces, close to how the desk's
 * faders move: fine near unity, coarse near the bottom. 0 is off.
 */
export function faderDb(pos: number): number {
	const p = clamp(pos, 0, 1);
	if (p <= 0) return -Infinity;
	if (p >= 0.5) return p * 40 - 30;
	if (p >= 0.25) return p * 80 - 50;
	if (p >= 0.0625) return p * 160 - 70;
	return p * 480 - 90;
}

/** The inverse of faderDb. */
export function faderPos(db: number): number {
	if (!Number.isFinite(db) || db <= -90) return 0;
	const d = Math.min(db, FADER_MAX_DB);
	if (d >= -10) return (d + 30) / 40;
	if (d >= -30) return (d + 50) / 80;
	if (d >= -60) return (d + 70) / 160;
	return (d + 90) / 480;
}

export function formatFaderDb(db: number): string {
	if (!Number.isFinite(db)) return 'Off';
	const r = Math.round(db * 10) / 10;
	if (r === 0) return '0 dB';
	return `${r > 0 ? '+' : '−'}${Math.abs(r).toFixed(1)} dB`;
}

export interface FaderReading {
	word: string;
	note: string;
}

export function faderReading(db: number): FaderReading {
	if (!Number.isFinite(db)) {
		return { word: 'Off', note: 'All the way down: nothing from this channel reaches the mix.' };
	}
	if (Math.abs(db) < 0.05) {
		return {
			word: 'Unity',
			note: 'The home position: the channel goes on exactly as loud as the gain made it.'
		};
	}
	if (db < 0) {
		return {
			word: 'Below unity',
			note: `${formatFaderDb(-db).replace('+', '')} quieter than the gain made it. Most faders sit a little below unity in a service.`
		};
	}
	return {
		word: 'Above unity',
		note: 'Louder than the gain made it, with little room left above. If a voice needs this, check its gain at the next sound check.'
	};
}
