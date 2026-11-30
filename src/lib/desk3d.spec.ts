// The sound desk trainer's 3D view, the pure parts: the sidecar, the fallback decision, the
// orbit and camera maths, picking, and the moving controls. Placeholder data only.
import { describe, expect, it } from 'vitest';
import {
	FALLBACK_WORDS,
	ORBIT_LIMITS,
	clampValue,
	desk3dFallback,
	desk3dFileKey,
	desk3dUrl,
	dragValue,
	fromOrbit,
	moveMs,
	ownerOf,
	parseDesk3d,
	pick3d,
	presetPose,
	spotBox,
	stepOrbit,
	stepValue,
	toOrbit,
	tweenPose,
	valueShare,
	valueWords,
	type Desk3dControl,
	type Vec3
} from './desk3d';
import { DESK_CONTROLS, DESK_VIEWS } from './content/desk-controls';

const cam = (position: Vec3, target: Vec3 = [0, 0.05, 0]) => ({ position, target, fov: 30 });
const sidecar = () => ({
	triangles: 1200,
	cameras: {
		'operator-seat': cam([0, 0.5, 0.8]),
		'top-down': cam([0, 1.5, 0.002]),
		'rear-panel': cam([0, 0.1, -1.5], [0, 0.1, 0])
	},
	controls: [
		{
			node: 'ch01_fader',
			kind: 'fader',
			center: [-0.35, 0.1, 0.12],
			radius: 0.017,
			view: 'operator-seat',
			axis: [0, 0, -1],
			range: [-0.066, 0.034],
			travel: 0.1
		},
		{
			node: 'strip_gain',
			kind: 'encoder',
			center: [-0.36, 0.17, -0.16],
			radius: 0.014,
			view: 'top-down',
			axis: [0, 1, 0],
			range: [-150, 150],
			endless: true
		},
		{
			node: 'ch01_mute',
			kind: 'button',
			center: [-0.35, 0.1, 0.05],
			radius: 0.01,
			view: 'nowhere'
		},
		{ node: 'rear_in_01', kind: 'socket', center: [-0.36, 0.1, -0.27], radius: 0.017, view: null }
	]
});

describe('parseDesk3d', () => {
	it('reads cameras and controls, and drops an unknown best view', () => {
		const set = parseDesk3d(sidecar())!;
		expect(Object.keys(set.cameras)).toEqual(['operator-seat', 'top-down', 'rear-panel']);
		expect(set.controls.ch01_fader).toMatchObject({
			kind: 'fader',
			travel: 0.1,
			range: [-0.066, 0.034]
		});
		expect(set.controls.strip_gain.endless).toBe(true);
		expect(set.controls.ch01_mute.view).toBeNull();
		expect(set.controls.ch01_mute.range).toBeUndefined();
		expect(set.triangles).toBe(1200);
	});
	it('gives null for any wrong shape, so the pictures stay', () => {
		const bad = [
			null,
			'x',
			{},
			{ ...sidecar(), controls: 'no' },
			{ ...sidecar(), cameras: { 'Bad View': cam([0, 1, 1]) } },
			{ ...sidecar(), cameras: { seat: { position: [0, 1], target: [0, 0, 0], fov: 30 } } },
			{ ...sidecar(), controls: [{ ...sidecar().controls[0], kind: 'lever' }] },
			{ ...sidecar(), controls: [{ ...sidecar().controls[0], node: '../x' }] },
			{ ...sidecar(), controls: [{ ...sidecar().controls[0], travel: undefined }] },
			{ ...sidecar(), controls: [{ ...sidecar().controls[1], range: [10, -10] }] },
			{ ...sidecar(), controls: [] }
		];
		for (const b of bad) expect(parseDesk3d(b)).toBeNull();
	});
});

describe('where the files live', () => {
	it('allows only the two files of a real version', () => {
		expect(desk3dFileKey('v5', 'model.glb.gz')).toBe('desk/v5/3d/model.glb.gz');
		expect(desk3dFileKey('v5', 'model.json')).toBe('desk/v5/3d/model.json');
		expect(desk3dFileKey('v5', 'controls.json')).toBeNull();
		expect(desk3dFileKey('v5', '../current.json')).toBeNull();
		expect(desk3dFileKey('latest', 'model.json')).toBeNull();
		expect(desk3dUrl('v5', 'model.json')).toBe('/my/learn/desk/3d/v5/model.json');
	});
});

describe('desk3dFallback', () => {
	const ok = { webgl: true, gunzip: true };
	it('opens on a capable device', () => {
		expect(desk3dFallback(ok)).toBeNull();
		expect(desk3dFallback({ ...ok, deviceMemory: 4, saveData: false })).toBeNull();
	});
	it('stays on the pictures for each reason, WebGL first', () => {
		expect(desk3dFallback({ ...ok, webgl: false, saveData: true })).toBe('no-webgl');
		expect(desk3dFallback({ ...ok, saveData: true })).toBe('save-data');
		expect(desk3dFallback({ ...ok, deviceMemory: 1 })).toBe('low-memory');
		expect(desk3dFallback({ ...ok, gunzip: false })).toBe('old-browser');
	});
	it('has a plain sentence for every reason, no dashes', () => {
		for (const w of Object.values(FALLBACK_WORDS)) {
			expect(w.length).toBeGreaterThan(20);
			expect(w).not.toMatch(/—/);
		}
	});
});

describe('orbit maths', () => {
	const t: Vec3 = [0, 0.05, 0];
	it('round-trips a camera position', () => {
		const p: Vec3 = [0.3, 0.6, 0.7];
		const back = fromOrbit(toOrbit(p, t), t);
		back.forEach((v, i) => expect(v).toBeCloseTo(p[i], 6));
	});
	it('never goes under the desk or past the zoom limits', () => {
		let o = toOrbit([0, 0.5, 0.8], t);
		for (let i = 0; i < 20; i++) o = stepOrbit(o, 'down');
		expect(o.polar).toBeCloseTo(ORBIT_LIMITS.maxPolar, 6);
		expect(fromOrbit(o, t)[1]).toBeGreaterThanOrEqual(t[1] - 1e-9);
		for (let i = 0; i < 40; i++) o = stepOrbit(o, 'in');
		expect(o.distance).toBe(ORBIT_LIMITS.minDistance);
		for (let i = 0; i < 40; i++) o = stepOrbit(o, 'out');
		expect(o.distance).toBe(ORBIT_LIMITS.maxDistance);
		for (let i = 0; i < 20; i++) o = stepOrbit(o, 'up');
		expect(o.polar).toBe(ORBIT_LIMITS.minPolar);
	});
	it('turns 15 degrees a press', () => {
		const o = toOrbit([0, 0.5, 0.8], t);
		expect(stepOrbit(o, 'right').azimuth - o.azimuth).toBeCloseTo(Math.PI / 12, 9);
		expect(stepOrbit(o, 'left').azimuth - o.azimuth).toBeCloseTo(-Math.PI / 12, 9);
	});
	it('keeps a preset inside the limits', () => {
		const p = presetPose(cam([0, 5, 0.001]));
		expect(toOrbit(p.position, p.target).distance).toBeCloseTo(ORBIT_LIMITS.maxDistance, 6);
	});
	it('moves round the desk, never through it, and lands exactly', () => {
		const a = { position: [0, 0.5, 0.8] as Vec3, target: t };
		const b = { position: [0, 0.1, -1.2] as Vec3, target: [0, 0.1, 0] as Vec3 };
		for (let i = 0; i <= 10; i++) {
			const p = tweenPose(a, b, i / 10);
			const d = Math.hypot(p.position[0], p.position[2]);
			expect(d).toBeGreaterThan(0.3);
		}
		const end = tweenPose(a, b, 1);
		end.position.forEach((v, i) => expect(v).toBeCloseTo(b.position[i], 6));
	});
	it('takes the short way round', () => {
		const a = { position: fromOrbit({ azimuth: 3, polar: 1, distance: 1 }, t), target: t };
		const b = { position: fromOrbit({ azimuth: -3, polar: 1, distance: 1 }, t), target: t };
		const mid = toOrbit(tweenPose(a, b, 0.5).position, t);
		expect(Math.abs(mid.azimuth)).toBeGreaterThan(3);
	});
	it('moves instantly under reduced motion, else in 450 to 900ms', () => {
		const a = { position: [0, 0.5, 0.8] as Vec3, target: t };
		const b = { position: [0, 0.1, -1.2] as Vec3, target: t };
		expect(moveMs(a, b, true)).toBe(0);
		const ms = moveMs(a, b, false);
		expect(ms).toBeGreaterThanOrEqual(450);
		expect(ms).toBeLessThanOrEqual(900);
	});
});

describe('picking', () => {
	const owner = new Map(DESK_CONTROLS.flatMap((d) => d.ids.map((id) => [id, d.key] as const)));
	it('maps a knob pointer to its knob and its trainer control', () => {
		const gain = DESK_CONTROLS.find((d) => d.ids.includes('strip_gain'))!;
		expect(ownerOf(['strip_gain__pointer', 'strip_gain', 'TOP_FRAME'], owner)).toBe(gain.key);
		expect(ownerOf(['static_top_frame', 'TOP_FRAME'], owner)).toBeNull();
	});
	it('every trainer view has a camera name the export makes', () => {
		const exported = [
			'operator-seat',
			'top-down',
			'closeup-channel-strip-section',
			'closeup-faders',
			'rear-panel'
		];
		for (const v of DESK_VIEWS) expect(exported).toContain(v.id);
	});
	it('a direct hit wins; a near miss picks the nearest control within 44px', () => {
		const spots = [
			{ key: 'a', box: spotBox(0.5, 0.5, 0.005, 0.005) },
			{ key: 'b', box: spotBox(0.53, 0.5, 0.005, 0.005) }
		];
		const minW = 44 / 1000;
		const minH = 44 / 600;
		expect(pick3d('c', 0.5, 0.5, spots, minW, minH)).toBe('c');
		expect(pick3d(null, 0.51, 0.5, spots, minW, minH)).toBe('a');
		expect(pick3d(null, 0.525, 0.5, spots, minW, minH)).toBe('b');
		expect(pick3d(null, 0.9, 0.9, spots, minW, minH)).toBeNull();
	});
});

describe('moving a control', () => {
	const set = parseDesk3d(sidecar())!;
	const fader = set.controls.ch01_fader;
	const knob = set.controls.strip_gain;
	it('steps and clamps a fader by a tenth of its travel', () => {
		expect(stepValue(fader, 0, 1)).toBeCloseTo(0.01, 9);
		expect(stepValue(fader, 0.03, 1)).toBeCloseTo(0.034, 9);
		expect(clampValue(fader, -1)).toBe(-0.066);
		expect(valueShare(fader, 0)).toBeCloseTo(0.66, 6);
		expect(valueWords(fader, 0)).toBe('66% of the way up');
	});
	it('turns a knob by 10 degrees, 45 for a big step, inside its range', () => {
		expect(stepValue(knob, 0, -1)).toBe(-10);
		expect(stepValue(knob, 140, 1, true)).toBe(150);
		expect(valueWords(knob, 0)).toBe('Pointing straight up');
		expect(valueWords(knob, -30)).toBe('30 degrees left');
	});
	it('a drag up raises a fader and turns a knob right; buttons do not move', () => {
		expect(dragValue(fader, 0, -50, 100)).toBeCloseTo(0.034, 9);
		expect(dragValue(knob, 0, -80, 160)).toBeGreaterThan(0);
		const btn = set.controls.ch01_mute as Desk3dControl;
		expect(stepValue(btn, 0, 1)).toBe(0);
		expect(dragValue(btn, 0, -50, 100)).toBe(0);
	});
});
