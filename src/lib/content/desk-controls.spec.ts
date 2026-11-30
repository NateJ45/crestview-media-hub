// The sound desk trainer's words: tied to real control ids, short, plain and public-safe.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { controlBox, parseControlMap } from '#lib/desk.js';
import {
	DESK_AREAS,
	DESK_CONTROLS,
	DESK_IDS,
	DESK_VIEWS,
	SIGNAL_STEPS,
	controlByKey,
	deskTrainerChecked
} from './desk-controls';

// A placeholder control map: the trainer's ids from the model, boxes rounded (no renders).
const map = parseControlMap(JSON.parse(readFileSync('fixtures/desk-controls.json', 'utf8')))!;

const sentences = (d: (typeof DESK_CONTROLS)[number]) =>
	[d.does, d.sunday, d.leave].filter((s): s is string => !!s);

describe('desk controls', () => {
	it('points every control at ids that exist in the control map', () => {
		const missing = [...DESK_IDS].filter((id) => !map[id]);
		expect(missing).toEqual([]);
	});
	it('can light every control in the view it names as its best', () => {
		const dark = DESK_CONTROLS.filter((d) => !controlBox(d.ids, map, d.view)).map((d) => d.key);
		expect(dark).toEqual([]);
	});
	it('covers what a volunteer needs, about 20 to 30 controls with unique keys', () => {
		expect(DESK_CONTROLS.length).toBeGreaterThanOrEqual(20);
		expect(DESK_CONTROLS.length).toBeLessThanOrEqual(30);
		expect(new Set(DESK_CONTROLS.map((d) => d.key)).size).toBe(DESK_CONTROLS.length);
		for (const k of ['gain', 'phantom', 'mute', 'fader', 'main', 'scenes', 'mic-inputs', 'aes50'])
			expect(controlByKey(k), k).toBeDefined();
	});
	it('keeps each line to one short sentence', () => {
		for (const d of DESK_CONTROLS) {
			expect(d.name.length, d.key).toBeLessThanOrEqual(24);
			for (const s of sentences(d)) {
				expect(s.length, `${d.key}: ${s}`).toBeLessThanOrEqual(130);
				expect(s, d.key).toMatch(/^[A-Z].*\.$/);
				expect(s.slice(0, -1), d.key).not.toMatch(/[.!?] [A-Z]/);
			}
			if (d.leave) expect(d.leave, d.key).toMatch(/^(Leave|Never|Once)/);
		}
	});
	it('says nothing a public repo must not hold, and no long dashes', () => {
		const text = JSON.stringify([DESK_CONTROLS, DESK_VIEWS]);
		expect(text).not.toMatch(/\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}/); // an IP address
		expect(text).not.toMatch(/@|https?:|serial|password|passcode|login|wi-?fi name|ssid/i);
		expect(text).not.toMatch(/behringer|midas|x32|churchfront/i); // no maker or brand text
		expect(text).not.toMatch(/—|–/);
	});
	it('never ties a socket number to a channel: since firmware 4.0 any input can reach any channel', () => {
		const text = JSON.stringify(DESK_CONTROLS);
		expect(text).not.toMatch(/same number|blocks? of (8|eight)|input 1 (is|goes to) channel 1/i);
	});
	it('uses only known areas, views and signal steps', () => {
		const areas = new Set(DESK_AREAS.map((a) => a.id));
		const views = new Set(DESK_VIEWS.map((v) => v.id));
		const steps = new Set(SIGNAL_STEPS.map((s) => s.id));
		for (const d of DESK_CONTROLS) {
			expect(areas.has(d.area), d.key).toBe(true);
			expect(views.has(d.view), d.key).toBe(true);
			if (d.step) expect(steps.has(d.step), d.key).toBe(true);
		}
		for (const v of DESK_VIEWS) expect(v.alt.length, v.id).toBeGreaterThan(40);
	});
	it('stays marked "Being checked" until Nathan has checked it against the desk', () => {
		expect(deskTrainerChecked).toBe(false);
	});
});
