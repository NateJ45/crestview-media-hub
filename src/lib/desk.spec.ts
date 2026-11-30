// The sound desk trainer's maths: reading a control map, boxes to rings and hit areas, views.
import { describe, expect, it } from 'vitest';
import {
	controlBox,
	deskImageUrl,
	idRange,
	parseControlMap,
	pickAt,
	ringPlace,
	unionBox,
	viewFor,
	type ControlMap
} from './desk';

const map: ControlMap = {
	a: { seat: { x: 0.1, y: 0.2, w: 0.1, h: 0.1, visible: true } },
	b: {
		seat: { x: 0.3, y: 0.2, w: 0.1, h: 0.1, visible: true },
		back: { x: 0.5, y: 0.5, w: 0.1, h: 0.1, visible: false }
	},
	c: { back: { x: 0.5, y: 0.5, w: 0.2, h: 0.1, visible: true } }
};

describe('parseControlMap', () => {
	it('reads the render set format and keeps only the ids asked for', () => {
		const raw = {
			image_aspect: '3:2',
			controls: [
				{ id: 'x', views: { seat: { x: 0, y: 0, w: 0.1, h: 0.1, visible: true } } },
				{ id: 'y', views: { seat: { x: 0.2, y: 0, w: 0.1, h: 0.1 } } }
			]
		};
		expect(parseControlMap(raw)).toEqual({
			x: { seat: { x: 0, y: 0, w: 0.1, h: 0.1, visible: true } },
			y: { seat: { x: 0.2, y: 0, w: 0.1, h: 0.1, visible: false } }
		});
		expect(Object.keys(parseControlMap(raw, new Set(['y']))!)).toEqual(['y']);
	});
	it('gives null for anything malformed, so the page falls back to the drawing', () => {
		expect(parseControlMap(null)).toBeNull();
		expect(parseControlMap({})).toBeNull();
		expect(parseControlMap({ controls: [{ id: 1, views: {} }] })).toBeNull();
		expect(parseControlMap({ controls: [{ id: 'x', views: { seat: { x: 'a' } } }] })).toBeNull();
		expect(
			parseControlMap({ controls: [{ id: 'x', views: { '../up': { x: 0, y: 0, w: 1, h: 1 } } }] })
		).toBeNull();
	});
});

describe('boxes', () => {
	it('unites boxes and clips them to the picture', () => {
		expect(
			unionBox([
				{ x: 0.1, y: 0.1, w: 0.1, h: 0.1 },
				{ x: 0.3, y: 0.15, w: 0.1, h: 0.1 }
			])
		).toEqual({ x: 0.1, y: 0.1, w: expect.closeTo(0.3), h: expect.closeTo(0.15) });
		expect(unionBox([{ x: -0.2, y: 0.9, w: 0.4, h: 0.3 }])).toEqual({
			x: 0,
			y: 0.9,
			w: expect.closeTo(0.2),
			h: expect.closeTo(0.1)
		});
		expect(unionBox([{ x: 1.5, y: 1.2, w: 0.1, h: 0.1 }])).toBeNull();
		expect(unionBox([])).toBeNull();
	});
	it('lights a group as one box and ignores hidden ones', () => {
		expect(controlBox(['a', 'b'], map, 'seat')).toEqual({
			x: 0.1,
			y: 0.2,
			w: expect.closeTo(0.3),
			h: expect.closeTo(0.1)
		});
		expect(controlBox(['b'], map, 'back')).toBeNull();
		expect(controlBox(['missing'], map, 'seat')).toBeNull();
	});
	it('places the ring by centre and size in percentages, so it stays right at any size', () => {
		expect(ringPlace({ x: 0.1, y: 0.2, w: 0.1, h: 0.1 }, 0)).toEqual({
			cx: 15,
			cy: 25,
			w: 10,
			h: 10
		});
		expect(ringPlace({ x: 0.1, y: 0.2, w: 0.1, h: 0.1 }, 0.01).w).toBe(12);
	});
});

describe('viewFor', () => {
	const views = ['seat', 'back'];
	it('stays on the current view when it shows the control', () => {
		expect(viewFor(['a'], map, views, 'seat', 'back')).toBe('seat');
	});
	it('moves to the best view, then any view that shows it', () => {
		expect(viewFor(['c'], map, views, 'seat', 'back')).toBe('back');
		expect(viewFor(['c'], map, views, 'seat', 'nowhere')).toBe('back');
	});
	it('gives null when no picture in the set shows it', () => {
		expect(viewFor(['c'], map, ['seat'], 'seat', 'back')).toBeNull();
	});
});

describe('pickAt', () => {
	const spots = [
		{ key: 'a', box: { x: 0.1, y: 0.1, w: 0.01, h: 0.01 } },
		{ key: 'b', box: { x: 0.13, y: 0.1, w: 0.01, h: 0.01 } }
	];
	it('gives a tiny control a hit area of at least the minimum, centred on it', () => {
		// 0.05 wide minimum: a's area runs 0.08 to 0.13 across.
		expect(pickAt(0.085, 0.105, spots, 0.05, 0.05)).toBe('a');
		expect(pickAt(0.5, 0.5, spots, 0.05, 0.05)).toBeNull();
	});
	it('picks the nearest centre where hit areas overlap', () => {
		expect(pickAt(0.118, 0.105, spots, 0.05, 0.05)).toBe('a');
		expect(pickAt(0.122, 0.105, spots, 0.05, 0.05)).toBe('b');
	});
});

it('numbers runs of ids and builds the picture address', () => {
	expect(idRange('rear_in_', 1, 3, 2)).toEqual(['rear_in_01', 'rear_in_02', 'rear_in_03']);
	expect(idRange('bus', 7, 8, 0, '_fader')).toEqual(['bus7_fader', 'bus8_fader']);
	expect(deskImageUrl('v2', 'top-down')).toBe('/my/learn/desk/img/v2/top-down.webp');
	expect(deskImageUrl('v5', 'top-down', 'light')).toBe('/my/learn/desk/img/v5/top-down-light.webp');
	expect(deskImageUrl('v5', 'closeup-faders', 'booth')).toBe(
		'/my/learn/desk/img/v5/closeup-faders-booth.webp'
	);
});
