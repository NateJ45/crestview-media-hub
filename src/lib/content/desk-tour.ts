// "A tour of the desk" on Learn: three simplified drawings of the tools the booth uses
// every week, with numbered spots. Public page: generic facts from the makers' manuals,
// never team-only detail, names or logins. Each desk has exactly one `key` spot, "the one
// button that matters". Positions are percentages of the drawing (x across, y down).
// Nathan checks every spot against the real booth: until then `checked` stays false and
// the page says "Being checked" (facts list in the hub-booth-build note).
import type { JobKey } from './hub.js';

export type DeskKey = 'pp' | 'x32' | 'atem';

export interface DeskSpot {
	n: number;
	x: number;
	y: number;
	title: string;
	text: string;
	key?: boolean;
}

export interface Desk {
	key: DeskKey;
	job: JobKey;
	tab: string;
	name: string;
	what: string;
	spots: DeskSpot[];
}

/** Flip to true once Nathan has checked the drawings against the booth. */
export const deskTourChecked = false;

export const desks: Desk[] = [
	{
		key: 'pp',
		job: 'pp',
		tab: 'Slides',
		name: 'ProPresenter, the slides computer',
		what: 'Puts the words of the songs, the readings and the notices on the screens.',
		spots: [
			{
				n: 1,
				x: 12,
				y: 42,
				title: 'The playlist',
				text: "This Sunday's service, in order. Each item is a song, a reading or a video."
			},
			{
				n: 2,
				x: 46,
				y: 46,
				title: 'The slides',
				text: 'Click a slide to put it on the screens. The coloured bar under each one is its group, like verse or chorus. The right arrow key moves on one slide.'
			},
			{
				n: 3,
				x: 86,
				y: 22,
				title: 'What the room sees',
				text: 'A small copy of the screens, so you can check without turning round.'
			},
			{
				n: 4,
				x: 86,
				y: 74,
				key: true,
				title: 'Screens on',
				text: 'The switch that sends slides to the screens. Green means on. If the words vanish from the screens, look here first.'
			},
			{
				n: 5,
				x: 50,
				y: 90,
				title: 'Clear',
				text: 'Takes the slide off the screens straight away. Handy if the wrong one goes up: clear it, then click the right one.'
			}
		]
	},
	{
		key: 'x32',
		job: 'sound',
		tab: 'Sound',
		name: 'The sound board',
		what: 'Every microphone has its own strip. You open the ones in use and set how loud they are.',
		spots: [
			{
				n: 1,
				x: 44,
				y: 12.5,
				title: 'Name screen',
				text: 'A small screen at the top of each strip that says whose microphone it is, so you never have to guess.'
			},
			{
				n: 2,
				x: 44,
				y: 31,
				title: 'Select',
				text: 'Picks a strip so the knobs at the top of the board work on it. Safe to press.'
			},
			{
				n: 3,
				x: 44,
				y: 47,
				title: 'Solo',
				text: 'Lets you listen to one microphone alone in the headphones. The room does not hear any change.'
			},
			{
				n: 4,
				x: 44,
				y: 62.5,
				key: true,
				title: 'Mute',
				text: 'Lit red means that microphone is off. If someone cannot be heard, look for red first.'
			},
			{
				n: 5,
				x: 44,
				y: 84,
				title: 'The slider',
				text: 'How loud that microphone is in the room. Up is louder. The line marked 0 is a normal place to start.'
			},
			{
				n: 6,
				x: 75,
				y: 84,
				title: 'Main',
				text: 'The one slider on the right that sets how loud the whole room is.'
			}
		]
	},
	{
		key: 'atem',
		job: 'stream',
		tab: 'Video',
		name: 'The video switcher',
		what: 'Chooses which camera or slide goes to the stream, and sends the stream out.',
		spots: [
			{
				n: 1,
				x: 64,
				y: 22,
				title: 'Live row',
				text: 'The top row. The button lit red is what people watching at home see right now.'
			},
			{
				n: 2,
				x: 64,
				y: 54,
				title: 'Next row',
				text: 'The row underneath. Lit green is the shot lined up next. Pick it here first; nobody sees it yet.'
			},
			{
				n: 3,
				x: 85,
				y: 22,
				title: 'Cut',
				text: 'Swaps green and red at once, in a blink.'
			},
			{
				n: 4,
				x: 85,
				y: 54,
				key: true,
				title: 'Auto',
				text: 'Swaps green and red with a soft fade. Most changes on a Sunday are this one button: pick the next shot, then press Auto.'
			},
			{
				n: 5,
				x: 64,
				y: 86,
				title: 'Sound for the stream',
				text: 'How loud the service is for people at home. It has its own level, separate from the room.'
			}
		]
	}
];
