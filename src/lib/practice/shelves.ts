// The Practice page's shelves (DESIGN.md "Practice drills", polish 2026-12-05): the drills by job
// area, in booth order. Every drill sits on exactly one shelf (shelves.spec.ts). Pure.
import { DRILLS, type Drill, type DrillId } from './drills.js';

export interface Shelf {
	id: string;
	title: string;
	/** The `semantics.ts` key for the shelf's icon tile. */
	sem: string;
	ids: readonly DrillId[];
}

export const SHELVES: readonly Shelf[] = [
	{
		id: 'sound',
		title: 'Sound',
		sem: 'job-sound',
		ids: ['find-the-control', 'find-the-fault', 'trace-the-signal']
	},
	{ id: 'slides', title: 'Slides', sem: 'job-pp', ids: ['on-cue', 'screens-on-cue'] },
	{
		id: 'stream',
		title: 'Stream and camera',
		sem: 'job-stream',
		ids: ['which-first', 'stream-check', 'frame-it', 'on-air', 'find-on-panel']
	},
	{
		id: 'creative',
		title: 'Photo and video',
		sem: 'job-photo',
		ids: ['shoot-or-skip', 'dim-room', 'fix-the-cut', 'recap-clip']
	},
	{ id: 'all', title: 'For every job', sem: 'practice', ids: ['signal-path', 'fix-or-flag'] }
];

/** The shelves with their drills; a drill on no shelf lands on the last one, so none is lost. */
export function drillShelves(drills: readonly Drill[] = DRILLS): (Shelf & { drills: Drill[] })[] {
	const placed = new Set(SHELVES.flatMap((s) => s.ids));
	const loose = drills.filter((d) => !placed.has(d.id));
	return SHELVES.map((s, i) => ({
		...s,
		drills: [
			...s.ids.map((id) => drills.find((d) => d.id === id)).filter((d): d is Drill => !!d),
			...(i === SHELVES.length - 1 ? loose : [])
		]
	})).filter((s) => s.drills.length);
}
