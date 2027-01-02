// A small drawn picture of each block type, for the page editor's sections list and its
// "Add a section" picker (DESIGN.md "Page editor"). Plain data: shapes on a 48 by 32 grid that
// `BlockGlyph.svelte` draws with the hub's tokens. A drawing says the block's layout, never
// its content, so it needs no words and no real picture. `Record<BlockType, ...>` makes a new
// block type fail the type check until it has a drawing and a group here.
import type { BlockType } from './types.js';

/** `img` a picture area, `head` a heading line, `line` a text line, `btn` a button, `box` an
 *  outlined card, `dot` a round mark (a face, a step number, a play button). */
export type Shape = [
	'img' | 'head' | 'line' | 'btn' | 'box' | 'dot',
	number,
	number,
	number,
	number
];

export type PictureGroup = 'words' | 'pictures' | 'rota' | 'forms';

export const PICTURE_GROUPS: { id: PictureGroup; label: string; help: string }[] = [
	{ id: 'words', label: 'Words', help: 'Headings, paragraphs, lists and quotes you write.' },
	{ id: 'pictures', label: 'Pictures and video', help: 'Photos, clips and the live stream.' },
	{
		id: 'rota',
		label: 'Fills itself in',
		help: 'Read live from the schedule or the guides list. You write the heading; the hub fills the rest.'
	},
	{ id: 'forms', label: 'Forms', help: 'Where a visitor types something.' }
];

const row3 = (y: number, h: number): Shape[] => [
	['box', 4, y, 12, h],
	['box', 18, y, 12, h],
	['box', 32, y, 12, h]
];

export const BLOCK_PICTURES: Record<BlockType, { group: PictureGroup; shapes: Shape[] }> = {
	hero: {
		group: 'words',
		shapes: [
			['img', 0, 0, 48, 32],
			['head', 5, 15, 24, 4],
			['line', 5, 21, 18, 2],
			['btn', 5, 25, 10, 3]
		]
	},
	statement: {
		group: 'words',
		shapes: [
			['line', 5, 5, 8, 2],
			['head', 5, 10, 30, 4],
			['head', 5, 16, 24, 4],
			['head', 5, 22, 28, 4],
			['img', 38, 8, 6, 8],
			['img', 38, 18, 6, 8]
		]
	},
	text: {
		group: 'words',
		shapes: [
			['box', 6, 6, 36, 20],
			['line', 10, 11, 28, 2],
			['line', 10, 15, 28, 2],
			['line', 10, 19, 18, 2]
		]
	},
	steps: {
		group: 'words',
		shapes: [
			['dot', 6, 5, 5, 5],
			['head', 14, 6, 16, 3],
			['dot', 6, 13, 5, 5],
			['head', 14, 14, 22, 3],
			['dot', 6, 21, 5, 5],
			['head', 14, 22, 14, 3]
		]
	},
	quote: {
		group: 'words',
		shapes: [
			['dot', 6, 6, 4, 4],
			['head', 12, 8, 28, 3],
			['head', 12, 14, 22, 3],
			['line', 12, 22, 12, 2]
		]
	},
	verse: {
		group: 'words',
		shapes: [
			['head', 10, 8, 28, 3],
			['head', 13, 14, 22, 3],
			['line', 19, 21, 10, 2],
			['line', 16, 26, 16, 1]
		]
	},
	cta: {
		group: 'words',
		shapes: [['head', 10, 5, 28, 4], ...row3(12, 8), ['btn', 17, 24, 14, 4]]
	},
	teams: {
		group: 'pictures',
		shapes: [
			['head', 4, 3, 18, 3],
			['img', 4, 9, 20, 20],
			['img', 26, 9, 8, 20],
			['img', 36, 9, 8, 20],
			['line', 6, 24, 12, 2]
		]
	},
	perks: {
		group: 'words',
		shapes: [
			['box', 4, 5, 22, 22],
			['head', 7, 9, 12, 3],
			['line', 7, 15, 16, 2],
			['box', 28, 5, 16, 10],
			['box', 28, 17, 16, 10]
		]
	},
	voices: {
		group: 'words',
		shapes: [
			['line', 4, 7, 8, 2],
			['box', 4, 21, 3, 3],
			['box', 8, 21, 3, 3],
			['head', 16, 6, 28, 4],
			['head', 16, 12, 24, 4],
			['head', 16, 18, 16, 4],
			['line', 16, 25, 10, 2]
		]
	},
	news: {
		group: 'words',
		shapes: [
			['line', 5, 6, 8, 2],
			['head', 16, 6, 24, 3],
			['line', 5, 14, 8, 2],
			['head', 16, 14, 20, 3],
			['line', 5, 22, 8, 2],
			['head', 16, 22, 26, 3]
		]
	},
	manifesto: {
		group: 'words',
		shapes: [
			['img', 0, 0, 48, 14],
			['box', 4, 10, 40, 20],
			['head', 8, 15, 28, 3],
			['head', 8, 21, 22, 3]
		]
	},
	photo: {
		group: 'pictures',
		shapes: [
			['img', 4, 5, 18, 22],
			['head', 26, 8, 16, 3],
			['line', 26, 14, 18, 2],
			['line', 26, 18, 14, 2],
			['btn', 26, 23, 9, 3]
		]
	},
	gallery: {
		group: 'pictures',
		shapes: [
			['img', 4, 5, 18, 22],
			['img', 24, 5, 9, 10],
			['img', 35, 5, 9, 10],
			['img', 24, 17, 20, 10]
		]
	},
	portfolio: {
		group: 'pictures',
		shapes: [
			['img', 3, 4, 24, 16],
			['img', 30, 10, 14, 17],
			['line', 3, 23, 14, 2]
		]
	},
	filmStrip: {
		group: 'pictures',
		shapes: [
			['img', 4, 3, 40, 16],
			['img', 4, 22, 9, 6],
			['img', 15, 22, 9, 6],
			['img', 26, 22, 9, 6],
			['img', 37, 22, 7, 6]
		]
	},
	jobPair: {
		group: 'words',
		shapes: [
			['box', 4, 4, 19, 24],
			['box', 25, 4, 19, 24],
			['line', 7, 9, 12, 2],
			['line', 28, 9, 12, 2]
		]
	},
	lineups: {
		group: 'words',
		shapes: [
			['head', 4, 4, 14, 3],
			['line', 4, 11, 17, 2],
			['line', 4, 16, 17, 2],
			['line', 4, 21, 17, 2],
			['head', 27, 4, 14, 3],
			['line', 27, 11, 17, 2],
			['line', 27, 16, 17, 2],
			['line', 27, 21, 17, 2]
		]
	},
	runningOrder: {
		group: 'words',
		shapes: [
			['head', 4, 5, 6, 2],
			['line', 14, 5, 28, 2],
			['head', 4, 13, 6, 2],
			['line', 14, 13, 24, 2],
			['head', 4, 21, 6, 2],
			['line', 14, 21, 26, 2]
		]
	},
	moments: {
		group: 'pictures',
		shapes: [
			['img', 0, 0, 48, 32],
			['box', 5, 6, 9, 20],
			['box', 16, 4, 16, 24],
			['box', 34, 6, 9, 20]
		]
	},
	video: {
		group: 'pictures',
		shapes: [
			['img', 6, 4, 36, 20],
			['dot', 21, 11, 6, 6],
			['line', 6, 27, 20, 2]
		]
	},
	liveStage: {
		group: 'pictures',
		shapes: [
			['img', 4, 4, 28, 24],
			['dot', 15, 13, 6, 6],
			['head', 35, 6, 9, 3],
			['line', 35, 12, 9, 2],
			['line', 35, 16, 7, 2]
		]
	},
	sermons: {
		group: 'pictures',
		shapes: [
			['img', 4, 5, 12, 9],
			['img', 18, 5, 12, 9],
			['img', 32, 5, 12, 9],
			['line', 4, 17, 10, 2],
			['line', 18, 17, 10, 2],
			['line', 32, 17, 10, 2],
			['head', 4, 24, 16, 3]
		]
	},
	deskTour: {
		group: 'pictures',
		shapes: [
			['box', 4, 14, 40, 10],
			['box', 8, 6, 10, 8],
			['box', 20, 4, 12, 10],
			['box', 34, 7, 7, 7],
			['line', 6, 27, 36, 1]
		]
	},
	hubPreview: {
		group: 'pictures',
		shapes: [
			['dot', 4, 6, 4, 4],
			['line', 10, 7, 10, 2],
			['dot', 4, 14, 4, 4],
			['line', 10, 15, 10, 2],
			['dot', 4, 22, 4, 4],
			['line', 10, 23, 10, 2],
			['box', 24, 4, 20, 24],
			['head', 27, 8, 10, 2],
			['line', 27, 13, 14, 2],
			['line', 27, 17, 14, 2]
		]
	},
	jobCards: {
		group: 'rota',
		shapes: [...row3(5, 10), ...row3(17, 10)]
	},
	openRoles: {
		group: 'rota',
		shapes: [
			['head', 4, 5, 18, 3],
			['line', 4, 12, 10, 2],
			['btn', 18, 12, 22, 2],
			['line', 4, 18, 10, 2],
			['btn', 18, 18, 12, 2],
			['line', 4, 24, 10, 2],
			['btn', 18, 24, 17, 2]
		]
	},
	thisSunday: {
		group: 'rota',
		shapes: [
			['box', 6, 5, 36, 22],
			['dot', 10, 9, 3, 3],
			['head', 15, 9, 14, 3],
			['line', 10, 16, 26, 2],
			['line', 10, 20, 20, 2]
		]
	},
	bench: {
		group: 'rota',
		shapes: [
			['head', 6, 6, 5, 6],
			['line', 6, 15, 8, 2],
			['head', 18, 6, 5, 6],
			['line', 18, 15, 8, 2],
			['head', 30, 6, 5, 6],
			['line', 30, 15, 8, 2],
			['line', 6, 24, 34, 1]
		]
	},
	figures: {
		group: 'rota',
		shapes: [
			['head', 4, 5, 12, 5],
			['line', 24, 7, 18, 2],
			['line', 4, 14, 40, 1],
			['head', 4, 16, 12, 5],
			['line', 24, 18, 18, 2],
			['line', 4, 25, 40, 1]
		]
	},
	shadowSundays: {
		group: 'rota',
		shapes: [
			['box', 4, 6, 12, 20],
			['head', 7, 10, 6, 4],
			['box', 18, 6, 12, 20],
			['head', 21, 10, 6, 4],
			['box', 32, 6, 12, 20],
			['head', 35, 10, 6, 4]
		]
	},
	controlRoom: {
		group: 'rota',
		shapes: [
			['dot', 5, 7, 3, 3],
			['line', 10, 8, 8, 1],
			['box', 20, 5, 8, 7],
			['line', 30, 8, 8, 1],
			['dot', 40, 7, 3, 3],
			['box', 5, 16, 38, 12],
			['line', 9, 20, 14, 2],
			['line', 9, 24, 24, 2]
		]
	},
	firstSunday: {
		group: 'rota',
		shapes: [
			['head', 5, 5, 12, 3],
			['line', 5, 11, 20, 2],
			['line', 5, 16, 18, 2],
			['line', 5, 21, 20, 2],
			['box', 30, 5, 13, 6],
			['box', 30, 13, 13, 6],
			['box', 30, 21, 13, 6]
		]
	},
	guides: {
		group: 'rota',
		shapes: [
			['img', 4, 5, 8, 6],
			['head', 15, 6, 22, 3],
			['img', 4, 13, 8, 6],
			['head', 15, 14, 18, 3],
			['img', 4, 21, 8, 6],
			['head', 15, 22, 24, 3]
		]
	},
	tryForm: {
		group: 'forms',
		shapes: [
			['head', 4, 6, 14, 3],
			['line', 4, 12, 16, 2],
			['line', 4, 16, 12, 2],
			['box', 24, 4, 20, 6],
			['box', 24, 12, 20, 6],
			['btn', 24, 21, 12, 5]
		]
	},
	signIn: {
		group: 'forms',
		shapes: [
			['head', 14, 5, 20, 3],
			['box', 10, 11, 28, 7],
			['btn', 10, 21, 28, 6]
		]
	}
};
