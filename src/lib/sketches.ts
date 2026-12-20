// The hub's drawings (2026-12-20, docs/DESIGN.md "Sketches"): twelve objects in the Crestview
// sketch style, each with a light and a dark file and a lighter cut for small sizes. Only
// `ui/Sketch` reads the files; a page names the drawing. Icons stay the job of semantics.ts.
import type { JobKey } from '#lib/content/hub.js';

export const SKETCHES = [
	'service',
	'sound',
	'slides',
	'stream',
	'camera',
	'photo',
	'video',
	'band',
	'rest',
	'door',
	'clipboard',
	'tray'
] as const;
export type SketchName = (typeof SKETCHES)[number];

/** The drawing at the top of a job's sheet. */
export const JOB_SKETCH: Record<JobKey, SketchName> = {
	sound: 'sound',
	pp: 'slides',
	stream: 'stream',
	cam: 'camera',
	photo: 'photo',
	video: 'video'
};

const files = import.meta.glob<string>('./assets/sketch/*.svg', {
	eager: true,
	query: '?url&no-inline',
	import: 'default'
});

/** At or under this many pixels the small cut is used: fewer, heavier lines. */
export const SMALL_SKETCH = 64;

export function sketchUrl(name: SketchName, theme: 'light' | 'dark', size: number): string {
	const small = size <= SMALL_SKETCH ? '-small' : '';
	return files[`./assets/sketch/${name}-${theme}${small}.svg`];
}
