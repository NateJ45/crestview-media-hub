// The drawings' small cut (docs/DESIGN.md "Sketches"): fewer, heavier lines, for 64px and under.
// Hand it to `ui/Sketch` as `cut`. Apart from sketches.ts so only a page that draws one loads it.
import type { SketchName, SketchTheme } from './sketches.js';

const files = import.meta.glob<string>('./*-small.svg', {
	base: './assets/sketch',
	eager: true,
	query: '?url&no-inline',
	import: 'default'
});

export const smallSketchUrl = (name: SketchName, theme: SketchTheme): string =>
	files[`./${name}-${theme}-small.svg`];
