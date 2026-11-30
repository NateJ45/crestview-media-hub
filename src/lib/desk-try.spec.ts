import { describe, expect, it } from 'vitest';
import {
	EQ_START,
	FADER_STOPS,
	FREQ_STOPS,
	GAIN_SOURCES,
	GAIN_STOPS,
	Q_STOPS,
	UNITY_STOP,
	bandSummary,
	boostAdvice,
	curvePath,
	eqDb,
	faderDb,
	faderPos,
	faderReading,
	formatFaderDb,
	formatHz,
	gainReading,
	gainZone,
	healthyGain,
	meterFraction,
	nearestIndex,
	peakingDb,
	regionFor,
	stops,
	widthWord,
	xForFreq,
	yForDb
} from './desk-try.js';

describe('stops and nearestIndex', () => {
	it('makes inclusive evenly spaced stops', () => {
		expect(stops(0, 1, 0.25)).toEqual([0, 0.25, 0.5, 0.75, 1]);
		expect(GAIN_STOPS[0]).toBe(-12);
		expect(GAIN_STOPS.at(-1)).toBe(60);
		expect(GAIN_STOPS).toHaveLength(73);
	});
	it('finds the nearest stop', () => {
		expect(nearestIndex([0, 10, 20], 14)).toBe(1);
		expect(nearestIndex([0, 10, 20], 99)).toBe(2);
		expect(nearestIndex([0, 10, 20], -5)).toBe(0);
	});
});

describe('gain and the meter', () => {
	it('reads too quiet, healthy, too hot and clipping', () => {
		expect(gainReading(-48, 10)).toMatchObject({
			zone: 'quiet',
			word: 'Too quiet',
			clipping: false
		});
		expect(gainReading(-48, 32)).toMatchObject({ zone: 'healthy', word: 'Healthy', peak: -16 });
		expect(gainReading(-48, 45)).toMatchObject({ zone: 'hot', word: 'Too hot', clipping: false });
		expect(gainReading(-48, 50)).toMatchObject({
			zone: 'hot',
			word: 'Clipping',
			clipping: true,
			peak: 0
		});
	});
	it('puts the edges where the words say', () => {
		expect(gainZone(-24.1)).toBe('quiet');
		expect(gainZone(-24)).toBe('healthy');
		expect(gainZone(-6)).toBe('healthy');
		expect(gainZone(-5.9)).toBe('hot');
	});
	it('never lets the body sit above the peak or under the floor', () => {
		const r = gainReading(-48, 0);
		expect(r.body).toBe(-60);
		expect(gainReading(-48, 32).body).toBe(-28);
	});
	it('every source can reach Healthy with the knob', () => {
		for (const s of GAIN_SOURCES) {
			const [lo, hi] = healthyGain(s.peak);
			expect(lo).toBeLessThan(hi);
			expect(gainReading(s.peak, Math.round((lo + hi) / 2)).zone).toBe('healthy');
		}
	});
	it('maps the meter from floor to top light', () => {
		expect(meterFraction(-60)).toBe(0);
		expect(meterFraction(-90)).toBe(0);
		expect(meterFraction(0)).toBe(1);
		expect(meterFraction(-30)).toBeCloseTo(0.5);
	});
});

describe('EQ', () => {
	it('a band reaches its gain at its own frequency', () => {
		for (const gain of [-12, -3, 6]) {
			expect(peakingDb(1000, { freq: 1000, gain, q: 1.4 })).toBeCloseTo(gain, 1);
		}
	});
	it('a band fades away far from its frequency', () => {
		expect(Math.abs(peakingDb(20, { freq: 4000, gain: 12, q: 2 }))).toBeLessThan(0.1);
	});
	it('narrow is narrower than wide', () => {
		const at = (q: number) => peakingDb(1400, { freq: 1000, gain: 12, q });
		expect(at(0.5)).toBeGreaterThan(at(6));
	});
	it('a flat EQ is flat everywhere', () => {
		for (const f of [20, 200, 2000, 20000]) expect(eqDb(f, EQ_START)).toBe(0);
	});
	it('bands add in dB', () => {
		const a = { freq: 200, gain: -6, q: 1 };
		const b = { freq: 5000, gain: 4, q: 1 };
		expect(eqDb(1000, [a, b])).toBeCloseTo(peakingDb(1000, a) + peakingDb(1000, b), 9);
	});
	it('has rising frequency stops from 20 Hz to 20 kHz', () => {
		expect(FREQ_STOPS[0]).toBe(20);
		expect(FREQ_STOPS.at(-1)).toBe(20000);
		for (let i = 1; i < FREQ_STOPS.length; i++)
			expect(FREQ_STOPS[i]).toBeGreaterThan(FREQ_STOPS[i - 1]);
		for (const b of EQ_START) expect(FREQ_STOPS).toContain(b.freq);
		for (const b of EQ_START) expect(Q_STOPS).toContain(b.q);
	});
	it('names the parts of the sound in plain words', () => {
		expect(regionFor(300).name).toBe('muddy');
		expect(regionFor(700).name).toBe('boxy');
		expect(regionFor(3500).name).toBe('harsh');
		expect(regionFor(15000).name).toBe('airy');
		expect(regionFor(40).name).toBe('rumble');
	});
	it('says what a band does', () => {
		expect(bandSummary({ freq: 400, gain: 0, q: 1 })).toMatch(/^Flat/);
		expect(bandSummary({ freq: 320, gain: -4, q: 1.4 })).toBe(
			'Cuts 4 dB around 320 Hz (muddy), medium: less muddy and clearer.'
		);
		expect(bandSummary({ freq: 12000, gain: 2.5, q: 0.5 })).toMatch(
			/^Boosts 2.5 dB around 12 kHz \(airy\), wide/
		);
	});
	it('nudges cut before boost only for a big boost', () => {
		expect(boostAdvice(EQ_START)).toBeNull();
		expect(boostAdvice([{ freq: 3000, gain: 3, q: 1 }])).toBeNull();
		expect(boostAdvice([{ freq: 3000, gain: 6, q: 1 }])).toMatch(/cutting/);
		expect(boostAdvice([{ freq: 300, gain: -9, q: 1 }])).toBeNull();
	});
	it('formats frequencies and widths', () => {
		expect(formatHz(80)).toBe('80 Hz');
		expect(formatHz(2500)).toBe('2.5 kHz');
		expect(formatHz(10000)).toBe('10 kHz');
		expect(widthWord(0.5)).toBe('wide');
		expect(widthWord(1.4)).toBe('medium');
		expect(widthWord(6)).toBe('narrow');
	});
	it('draws the curve inside its box, flat in the middle', () => {
		expect(xForFreq(20, 400)).toBe(0);
		expect(xForFreq(20000, 400)).toBeCloseTo(400);
		expect(yForDb(0, 200)).toBe(100);
		expect(yForDb(99, 200)).toBe(0);
		const d = curvePath(EQ_START, 400, 200, 4);
		expect(d.startsWith('M0.0 100.0')).toBe(true);
		expect(d.split('L')).toHaveLength(5);
	});
});

describe('fader', () => {
	it('puts unity three quarters of the way up', () => {
		expect(faderDb(0.75)).toBe(0);
		expect(FADER_STOPS[UNITY_STOP]).toBe(0.75);
		expect(faderDb(1)).toBe(10);
		expect(faderDb(0)).toBe(-Infinity);
		expect(faderDb(0.5)).toBe(-10);
		expect(faderDb(0.25)).toBe(-30);
	});
	it('only goes down as the fader goes down', () => {
		for (let i = 1; i < FADER_STOPS.length; i++) {
			expect(faderDb(FADER_STOPS[i])).toBeGreaterThan(faderDb(FADER_STOPS[i - 1]));
		}
	});
	it('faderPos undoes faderDb', () => {
		for (const p of [0.01, 0.05, 0.1, 0.3, 0.6, 0.75, 0.9, 1]) {
			expect(faderPos(faderDb(p))).toBeCloseTo(p, 9);
		}
		expect(faderPos(-Infinity)).toBe(0);
		expect(faderPos(40)).toBe(1);
	});
	it('says what the numbers mean', () => {
		expect(faderReading(-Infinity).word).toBe('Off');
		expect(faderReading(0).word).toBe('Unity');
		expect(faderReading(-4.5)).toMatchObject({ word: 'Below unity' });
		expect(faderReading(-4.5).note).toMatch(/^4.5 dB quieter/);
		expect(faderReading(3).word).toBe('Above unity');
		expect(formatFaderDb(-Infinity)).toBe('Off');
		expect(formatFaderDb(0)).toBe('0 dB');
		expect(formatFaderDb(-4.5)).toBe('−4.5 dB');
		expect(formatFaderDb(10)).toBe('+10.0 dB');
	});
});
