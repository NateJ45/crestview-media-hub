// Shot spots, the pure part. Placeholder spots only.
import { describe, expect, it } from 'vitest';
import type { MapInput } from './gear-map.js';
import {
	addSpotBox,
	cleanSpot,
	cleanSpots,
	defaultSpot,
	KEEP_CLEAR_BOX,
	SPOT_BOX,
	sizeBox,
	spotsFor,
	spotWords,
	tagsInUse
} from './shot-spots.js';

const empty: MapInput = {
	name: 'Spots',
	room: 'Main',
	width: 1200,
	height: 800,
	boxes: [],
	lines: []
};

describe('cleanSpot', () => {
	it('keeps a spot tidy and drops tags it does not know', () => {
		const r = cleanSpot({
			type: 'spot',
			job: 'video',
			lens: '  24-105   at 70 ',
			samples: ['media:pic-one', 'pic-one'],
			tags: ['baptism', 'party', 'baptism']
		});
		expect(r).toEqual({
			ok: true,
			spot: {
				type: 'spot',
				job: 'video',
				lens: '24-105 at 70',
				light: '',
				note: '',
				samples: ['pic-one'],
				tags: ['baptism']
			}
		});
	});

	it('needs a reason for a keep-clear area and carries nothing else', () => {
		expect(cleanSpot({ type: 'keep-clear' }).ok).toBe(false);
		expect(
			cleanSpot({ type: 'keep-clear', note: 'Communion route', lens: 'x', tags: ['vbs'] })
		).toEqual({
			ok: true,
			spot: { ...defaultSpot('keep-clear'), note: 'Communion route' }
		});
	});

	it('refuses too many samples, odd ids, an unknown type and long words', () => {
		expect(cleanSpot({ type: 'spot', samples: ['a', 'b', 'c', 'd'] }).ok).toBe(false);
		expect(cleanSpot({ type: 'spot', samples: ['../x'] }).ok).toBe(false);
		expect(cleanSpot({ type: 'pin' }).ok).toBe(false);
		expect(cleanSpot({ type: 'spot', lens: 'x'.repeat(81) }).ok).toBe(false);
	});
});

describe('cleanSpots', () => {
	it('fills plain spots for boxes with no details and keys problems by box', () => {
		expect(
			cleanSpots(['a', 'b'], { b: { type: 'spot', job: 'photo' }, gone: { type: 'spot' } })
		).toEqual({
			ok: true,
			spots: { a: defaultSpot(), b: { ...defaultSpot(), job: 'photo' } }
		});
		expect(cleanSpots(['a'], { a: { type: 'keep-clear' } })).toMatchObject({
			ok: false,
			problems: { a: expect.any(String) }
		});
	});
});

describe('editing helpers', () => {
	it('adds a spot or a larger keep-clear area in a free place', () => {
		const one = addSpotBox(empty, 'spot', 'Back left', 'spotaaa');
		const two = one && addSpotBox(one.draft, 'keep-clear', 'Front', 'keepaaa');
		expect(two?.draft.boxes.map((b) => [b.id, b.w, b.h])).toEqual([
			['spotaaa', SPOT_BOX.w, SPOT_BOX.h],
			['keepaaa', KEEP_CLEAR_BOX.w, KEEP_CLEAR_BOX.h]
		]);
		expect(addSpotBox(empty, 'spot', '   ')).toBeNull();
		// The two never overlap.
		const [a, b] = two!.draft.boxes;
		expect(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y).toBe(true);
	});

	it('sizes a box by grid steps within the limits', () => {
		const d = addSpotBox(empty, 'spot', 'Back left', 'spotaaa')!.draft;
		expect(sizeBox(d, 'spotaaa', 1, 1).boxes[0]).toMatchObject({ w: 300, h: 120 });
		expect(sizeBox(d, 'spotaaa', -20, -20).boxes[0]).toMatchObject({ w: 80, h: 80 });
	});
});

describe('reading', () => {
	const boxes = [
		{ id: 'a', gearId: '', label: 'A', x: 0, y: 0, w: 80, h: 80, status: 'installed' as const },
		{ id: 'b', gearId: '', label: 'B', x: 0, y: 0, w: 80, h: 80, status: 'installed' as const },
		{ id: 'k', gearId: '', label: 'K', x: 0, y: 0, w: 80, h: 80, status: 'installed' as const }
	];
	const spots = {
		a: { ...defaultSpot(), tags: ['baptism' as const] },
		b: defaultSpot(),
		k: { ...defaultSpot('keep-clear'), note: 'Route' }
	};
	it('lights spots for a tag and never a keep-clear area', () => {
		expect(spotsFor(boxes, spots)).toEqual(['a', 'b']);
		expect(spotsFor(boxes, spots, 'baptism')).toEqual(['a']);
		expect(tagsInUse(spots)).toEqual(['baptism']);
	});
	it('words a spot and a keep-clear area', () => {
		expect(spotWords('Back left', { ...defaultSpot(), job: 'photo', lens: '70mm' })).toBe(
			'Back left (Photo). Lens and settings: 70mm'
		);
		expect(spotWords('Front', spots.k)).toBe('Keep clear: Front. Route');
	});
});
