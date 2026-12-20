// The hub's drawings (2026-12-20, docs/DESIGN.md "Sketches"): 28 objects in the Crestview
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
	'tray',
	'calendar',
	'book',
	'badge',
	'magnifier',
	'envelope',
	'chart',
	'bubbles',
	'case',
	'toolbox',
	'picture',
	'swatches',
	'lamp',
	'clock',
	'map',
	'music',
	'certificate'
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

/** The drawing an empty page shows for its icon, when it names none itself (`EmptyState`). */
const ICON_SKETCH: Record<string, SketchName> = {
	calendar: 'calendar',
	book: 'book',
	bulb: 'lamp',
	help: 'lamp',
	camera: 'photo',
	chart: 'chart',
	gauge: 'chart',
	chat: 'bubbles',
	check: 'clipboard',
	list: 'clipboard',
	clock: 'clock',
	history: 'clock',
	image: 'picture',
	layers: 'case',
	mail: 'envelope',
	palette: 'swatches',
	type: 'swatches',
	route: 'map',
	search: 'magnifier',
	slides: 'slides',
	team: 'badge',
	user: 'badge',
	'user-plus': 'badge',
	video: 'video',
	wrench: 'toolbox'
};
export const sketchForIcon = (icon: string): SketchName => ICON_SKETCH[icon] ?? 'tray';

// Only the full cut: this list of addresses goes to every page that can be empty, so the small cut
// has a list of its own (sketches-small.ts).
const files = import.meta.glob<string>(['./*.svg', '!./*-small.svg'], {
	base: './assets/sketch',
	eager: true,
	query: '?url&no-inline',
	import: 'default'
});

export type SketchTheme = 'light' | 'dark';
export const sketchUrl = (name: SketchName, theme: SketchTheme): string =>
	files[`./${name}-${theme}.svg`];
