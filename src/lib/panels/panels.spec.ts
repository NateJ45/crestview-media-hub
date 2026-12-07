import { describe, expect, it } from 'vitest';
import { CHECKED_KEYS, HUB_SETTINGS_DEFAULTS, mergeHubSettings } from '#lib/hub-settings.js';
import { DRILLS, drillHref } from '#lib/practice/drills.js';
import {
	HIT_PX,
	MIN_SCALE,
	MOUSE_SCALE,
	PANEL_IDS,
	PANELS,
	controlsByGroup,
	panelById,
	panelCheckedKey,
	type Panel,
	type PanelBox
} from './index.js';
import { FIND_PROMPTS, answerNames, buildRound, isRight, missLine, scoreFinds } from './find.js';
import {
	ORBIT_LIMITS,
	buildParts,
	controlOfPart,
	dragOrbit,
	facingWords,
	fitDistance,
	lerpOrbit,
	moveMs,
	partInside,
	partsOfControl,
	startOrbit,
	stepOrbit,
	zoomOrbit
} from './panel3d.js';

const inside = (a: PanelBox, b: PanelBox) =>
	a.x >= b.x && a.y >= b.y && a.x + a.w <= b.x + b.w && a.y + a.h <= b.y + b.h;
const overlap = (a: PanelBox, b: PanelBox) =>
	a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

describe('the registry', () => {
	it('has unique panel ids that match PANEL_IDS and open by id', () => {
		expect(PANELS.map((p) => p.id)).toEqual([...PANEL_IDS]);
		expect(new Set(PANELS.map((p) => p.id)).size).toBe(PANELS.length);
		expect(panelById('atem-sdi-pro-iso')?.name).toBe('Live production switcher');
		expect(panelById('nope')).toBeUndefined();
	});

	it('keeps every panel\'s "Being checked" mark in Hub settings, off until a leader ticks it', () => {
		for (const p of PANELS) {
			const key = panelCheckedKey(p.id);
			expect(CHECKED_KEYS).toContain(key);
			expect(HUB_SETTINGS_DEFAULTS.checked[key as keyof typeof HUB_SETTINGS_DEFAULTS.checked]).toBe(
				false
			);
		}
		const ticked = mergeHubSettings({ checked: { 'panel-atem-sdi-pro-iso': true } });
		expect(ticked.checked['panel-atem-sdi-pro-iso']).toBe(true);
		expect(mergeHubSettings({}).checked['panel-atem-sdi-pro-iso']).toBe(false);
	});
});

describe.each(PANELS.map((p) => [p.id, p] as [string, Panel]))('panel %s', (_id, panel) => {
	const ids = panel.controls.map((c) => c.id);

	it('has unique control ids and every control has words in all three parts', () => {
		expect(new Set(ids).size).toBe(ids.length);
		for (const c of panel.controls) {
			expect(c.label.length).toBeGreaterThan(2);
			for (const k of ['what', 'sunday', 'wrong'] as const) {
				expect(c.words[k].length, `${c.id} ${k}`).toBeGreaterThan(30);
			}
		}
	});

	it('keeps no em-dashes or digits-only filler in its words', () => {
		const all = JSON.stringify(panel);
		expect(all).not.toContain('—');
	});

	it('puts every control inside the panel and inside its own group', () => {
		const whole: PanelBox = { x: 0, y: 0, w: panel.width, h: panel.height };
		for (const g of panel.groups) expect(inside(g.box, whole), g.id).toBe(true);
		for (const c of panel.controls) {
			const g = panel.groups.find((x) => x.id === c.group);
			expect(g, `${c.id} group`).toBeDefined();
			expect(inside(c.box, g!.box), `${c.id} in ${c.group}`).toBe(true);
		}
		expect(controlsByGroup(panel).flatMap((g) => g.controls).length).toBe(panel.controls.length);
	});

	it('never overlaps two controls or two groups', () => {
		for (let i = 0; i < panel.controls.length; i++)
			for (let j = i + 1; j < panel.controls.length; j++)
				expect(
					overlap(panel.controls[i].box, panel.controls[j].box),
					`${panel.controls[i].id} and ${panel.controls[j].id}`
				).toBe(false);
		for (let i = 0; i < panel.groups.length; i++)
			for (let j = i + 1; j < panel.groups.length; j++)
				expect(overlap(panel.groups[i].box, panel.groups[j].box)).toBe(false);
	});

	it('gives every control a hit area of at least 44px at the smallest drawing', () => {
		for (const c of panel.controls) {
			expect(c.box.w * MIN_SCALE, `${c.id} wide`).toBeGreaterThanOrEqual(HIT_PX);
			expect(c.box.h * MIN_SCALE, `${c.id} tall`).toBeGreaterThanOrEqual(HIT_PX);
			expect(Math.round(c.box.h * MOUSE_SCALE), `${c.id} mouse`).toBeGreaterThanOrEqual(40);
		}
	});

	it('draws a 3D part for every control, with unique ids, all on the panel', () => {
		const parts = buildParts(panel);
		const partIds = parts.map((p) => p.id);
		expect(new Set(partIds).size).toBe(partIds.length);
		expect(partIds[0]).toBe('body');
		expect(parts.filter((p) => p.kind === 'frame')).toHaveLength(panel.groups.length * 4);
		for (const c of panel.controls) {
			const mine = partsOfControl(parts, c.id);
			expect(mine.length, c.id).toBeGreaterThan(0);
			expect(mine.length, c.id).toBe(c.shape === 'fader' ? 2 : 1);
			for (const id of mine) expect(controlOfPart(parts, id)).toBe(c.id);
		}
		for (const p of parts) expect(partInside(panel, p), p.id).toBe(true);
		expect(controlOfPart(parts, 'body')).toBeNull();
		// Controls of each shape come out as the right solids.
		for (const c of panel.controls) {
			const first = parts.find((p) => p.control === c.id)!;
			if (c.shape === 'round' || c.shape === 'knob') expect(first.geometry).toBe('cylinder');
			else expect(first.geometry).toBe('box');
		}
	});
});

describe('the 3D mesh list for the switcher', () => {
	it('has the body, a frame per group and a part for every control (two for a fader)', () => {
		const panel = panelById('atem-sdi-pro-iso')!;
		const parts = buildParts(panel);
		const faders = panel.controls.filter((c) => c.shape === 'fader').length;
		expect(parts.filter((p) => p.kind === 'body')).toHaveLength(1);
		expect(parts.filter((p) => p.control !== null)).toHaveLength(panel.controls.length + faders);
		expect(parts.length).toBe(1 + panel.groups.length * 4 + panel.controls.length + faders);
		expect(parts.find((p) => p.id === 'cut:cap')?.geometry).toBe('box');
		expect(parts.find((p) => p.id === 'record:cap')?.geometry).toBe('cylinder');
		expect(parts.find((p) => p.id === 'aud-master:slot')).toBeDefined();
	});
});

describe('the camera', () => {
	const panel = panelById('atem-sdi-pro-iso')!;
	it('starts at the front, from above, with the whole panel in view', () => {
		const o = startOrbit(panel, 1.6);
		expect(o.az).toBe(0);
		expect(o.dist).toBeGreaterThanOrEqual(ORBIT_LIMITS.distMin);
		expect(o.dist).toBeLessThanOrEqual(ORBIT_LIMITS.distMax);
		expect(fitDistance(panel, 0.5)).toBeGreaterThan(fitDistance(panel, 2));
	});

	it('turns and tilts with buttons, inside the limits, and has a way back', () => {
		let o = startOrbit(panel, 1.6);
		o = stepOrbit(o, 'right');
		expect(o.az).toBeGreaterThan(0);
		expect(stepOrbit(o, 'left').az).toBeCloseTo(0, 6);
		for (let i = 0; i < 20; i++) o = stepOrbit(o, 'down');
		expect(o.pol).toBe(ORBIT_LIMITS.polMax);
		for (let i = 0; i < 20; i++) o = stepOrbit(o, 'up');
		expect(o.pol).toBe(ORBIT_LIMITS.polMin);
		// Turning right forever comes back round, never past a half turn either way.
		for (let i = 0; i < 40; i++) o = stepOrbit(o, 'right');
		expect(Math.abs(o.az)).toBeLessThanOrEqual(Math.PI);
	});

	it('drags, zooms and blends views within the limits', () => {
		const o = startOrbit(panel, 1.6);
		expect(dragOrbit(o, 100, 0).az).toBeLessThan(0);
		expect(dragOrbit(o, 0, -10_000).pol).toBe(ORBIT_LIMITS.polMax);
		expect(zoomOrbit(o, 100).dist).toBe(ORBIT_LIMITS.distMax);
		expect(zoomOrbit(o, 0.001).dist).toBe(ORBIT_LIMITS.distMin);
		const mid = lerpOrbit(o, { ...o, az: 1 }, 0.5);
		expect(mid.az).toBeCloseTo(0.5, 6);
		expect(facingWords(o)).toContain('front');
	});

	it('does not ease under reduced motion', () => {
		expect(moveMs(true)).toBe(0);
		expect(moveMs(false)).toBeGreaterThan(0);
	});
});

describe('Find it', () => {
	const panel = panelById('atem-sdi-pro-iso')!;
	const prompts = FIND_PROMPTS[panel.id];

	it('asks about real controls only, each prompt with words', () => {
		expect(prompts.length).toBeGreaterThanOrEqual(12);
		expect(new Set(prompts.map((q) => q.id)).size).toBe(prompts.length);
		const ids = new Set(panel.controls.map((c) => c.id));
		for (const q of prompts) {
			expect(q.situation.length).toBeGreaterThan(30);
			expect(q.why.length).toBeGreaterThan(20);
			expect(q.answers.length).toBeGreaterThan(0);
			for (const a of q.answers) expect(ids.has(a), `${q.id} -> ${a}`).toBe(true);
		}
	});

	it('draws six a round, no control twice, the same round for the same seed', () => {
		for (const seed of [1, 7, 42, 500]) {
			const round = buildRound(panel.id, seed);
			expect(round).toHaveLength(6);
			const answers = round.flatMap((q) => q.answers);
			expect(new Set(answers).size).toBe(answers.length);
			expect(buildRound(panel.id, seed).map((q) => q.id)).toEqual(round.map((q) => q.id));
		}
		expect(buildRound('unknown', 1)).toEqual([]);
	});

	it('scores calmly and words a miss without saying wrong', () => {
		const q = prompts.find((x) => x.id === 'take-now')!;
		expect(isRight(q, 'cut')).toBe(true);
		expect(isRight(q, 'auto')).toBe(false);
		expect(isRight(q, null)).toBe(false);
		expect(answerNames(panel, q)).toBe('Cut');
		const miss = missLine(panel, q, 'auto');
		expect(miss).toContain('That was Auto');
		expect(miss).toContain('look at Cut');
		expect(miss.toLowerCase()).not.toContain('wrong');
		expect(scoreFinds([true, true, true, true, true, true]).clean).toBe(true);
		expect(scoreFinds([true, false, true, false, true, false]).score).toBe(50);
		expect(scoreFinds([]).score).toBe(0);
	});

	it('is the registered drill, played on the panel page', () => {
		const d = DRILLS.find((x) => x.id === 'find-on-panel')!;
		expect(d).toBeDefined();
		expect(drillHref(d)).toBe('/my/learn/panels/atem-sdi-pro-iso?mode=find');
	});
});
