import { describe, expect, it } from 'vitest';
import { countsFor, laneColumns, lanesOf } from './control-room';

const s = (label: string, lane?: string, job?: 'sound') => ({ label, text: '', lane, job });

describe('control room lanes', () => {
	it('ends every lane in the last column', () => {
		expect(laneColumns(2)).toEqual([1, 4]);
		expect(laneColumns(3)).toEqual([1, 2, 4]);
		expect(laneColumns(4)).toEqual([1, 2, 3, 4]);
		expect(laneColumns(0)).toEqual([]);
	});

	it('groups stages by lane and lets an unnamed stage join the lane before', () => {
		const lanes = lanesOf([
			s('Mics', 'Sound'),
			s('Desk', 'Sound', 'sound'),
			s('Room', ''),
			s('Cameras', 'Picture'),
			s('Camera', 'Picture')
		]);
		expect(lanes.map((l) => [l.name, l.nodes.map((n) => n.stage.label)])).toEqual([
			['Sound', ['Mics', 'Desk', 'Room']],
			['Picture', ['Cameras', 'Camera']]
		]);
		expect(lanes[0].nodes.map((n) => n.col)).toEqual([1, 2, 4]);
	});

	it('reads the live counts and flags a thin bench, or nothing without a row', () => {
		const bench = [{ key: 'sound' as const, job: 'Sound', trained: 2, learning: 1 }];
		expect(countsFor(bench, 'sound')).toEqual({ trained: 2, learning: 1, wanted: true });
		expect(countsFor(bench, 'cam')).toBeNull();
		expect(countsFor(undefined, 'sound')).toBeNull();
	});
});
