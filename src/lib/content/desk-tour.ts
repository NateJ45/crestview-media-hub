// "A tour of the desk" on Learn: a detailed drawing of each tool the booth uses every week
// (components/desk/DeskPro, DeskX32, DeskAtem), laid out from the makers' manuals, with numbered
// spots, and a real photo of the gear where a freely licensed one exists. Public page: generic
// facts from the manuals, never team-only detail, names or logins. Each desk has exactly one
// `key` spot, "the one button that matters". Positions are percentages of the drawing (x
// across, y down), worked out from the drawing's own viewBox. Nathan checks every spot against
// the real booth: until then `deskTourChecked` stays false and the page says "Being checked".
import type { JobKey } from './hub.js';

export type DeskKey = 'pp' | 'x32' | 'atem';

export interface DeskSpot {
	n: number;
	x: number;
	y: number;
	title: string;
	text: string;
	key?: boolean;
	/** Where a spot beside a small part points (x, y percentages), so it never covers it. */
	at?: [number, number];
}

/** A freely licensed photo of the same model, credited on the page. No people in it. */
export interface DeskPhoto {
	/** Under static/desk/, at 800 and 1600 wide: `<name>-800.webp`, `<name>-1600.webp`. */
	name: string;
	width: number;
	height: number;
	alt: string;
	author: string;
	licence: string;
	licenceUrl: string;
	source: string;
}

export interface Desk {
	key: DeskKey;
	job: JobKey;
	tab: string;
	name: string;
	what: string;
	/** The drawing's width over its height (its viewBox). */
	ratio: number;
	/** Which manual the drawing was laid out from, said under it. */
	from: string;
	spots: DeskSpot[];
	photo?: DeskPhoto;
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
		ratio: 1000 / 600,
		from: "Laid out from ProPresenter's user guide. Ours may be arranged a little differently.",
		spots: [
			{
				n: 1,
				x: 17,
				y: 52,
				title: 'The playlist',
				text: "This Sunday's service, in order, down the left. Each item is a song, a reading or a video."
			},
			{
				n: 2,
				x: 45,
				y: 42,
				title: 'The slides',
				text: 'Click a slide to put it on the screens; the one showing now has an outline. The coloured bar under each is its group, like verse or chorus. The right arrow key moves on one slide.'
			},
			{
				n: 3,
				x: 76,
				y: 62,
				at: [79.6, 24],
				title: 'What the room sees',
				text: 'A live copy of the screens, top right, so you can check without turning round.'
			},
			{
				n: 4,
				x: 72,
				y: 5.5,
				at: [86.4, 4.5],
				key: true,
				title: 'Screens on',
				text: 'The Audience button at the top right turns the screens on and off. Lit means on. If the words vanish from the screens, look here first. Ctrl+1 (Cmd+1 on a Mac) does the same.'
			},
			{
				n: 5,
				x: 93,
				y: 44,
				at: [91.5, 22],
				title: 'Clear',
				text: 'The big X beside the preview takes everything off the screens at once; the small buttons next to it clear one thing, like just the slide. Handy if the wrong one goes up: clear it, then click the right one. F2 clears the slide, F1 clears everything.'
			}
		]
	},
	{
		key: 'x32',
		job: 'sound',
		tab: 'Sound',
		name: 'The sound board',
		what: 'Every microphone has its own strip. You open the ones in use and set how loud they are.',
		ratio: 600 / 480,
		from: "Four strips and Main, close up, laid out from the board maker's manual.",
		spots: [
			{
				n: 1,
				x: 10.8,
				y: 8.8,
				title: 'Select',
				text: 'The top button of each strip. It picks that strip so the knobs at the top of the board work on it. Safe to press.'
			},
			{
				n: 2,
				x: 26.8,
				y: 32,
				title: 'Solo',
				text: 'Lets you listen to one microphone alone in the headphones. The room does not hear any change.'
			},
			{
				n: 3,
				x: 10.8,
				y: 45,
				title: 'Name screen',
				text: 'A small lit screen in the middle of each strip that says which microphone it is, so you never have to guess.'
			},
			{
				n: 4,
				x: 72.5,
				y: 52,
				at: [46.5, 52],
				key: true,
				title: 'Mute',
				text: 'Lit red means that microphone is off, like VOX 1 in the drawing. If someone cannot be heard, look for red first.'
			},
			{
				n: 5,
				x: 26.8,
				y: 73.3,
				title: 'The slider',
				text: 'How loud that microphone is in the room. Up is louder. The line marked 0 is a normal place to start.'
			},
			{
				n: 6,
				x: 85.8,
				y: 73.3,
				title: 'Main',
				text: 'The slider on the far right, marked MAIN, sets how loud the whole room is.'
			}
		],
		photo: {
			name: 'x32',
			width: 1600,
			height: 830,
			alt: 'A Behringer X32 sound board seen from above: rows of sliders along the bottom, coloured name screens and red mute buttons above them, and a colour screen at the top right.',
			author: 'Cjp24',
			licence: 'CC BY-SA 4.0',
			licenceUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
			source: 'https://commons.wikimedia.org/wiki/File:Behringer_X32_(1).jpg'
		}
	},
	{
		key: 'atem',
		job: 'stream',
		tab: 'Video',
		name: 'The video switcher',
		what: 'Chooses which camera or slide goes to the stream, and sends the stream out.',
		ratio: 1000 / 440,
		from: "Button for button from the switcher maker's manual.",
		spots: [
			{
				n: 1,
				x: 24.8,
				y: 94,
				at: [18.6, 86.5],
				title: 'The four shots',
				text: 'The big buttons 1 to 4, one for each camera or the slides. Lit red is what people watching at home see right now. Lit green is the shot lined up next.'
			},
			{
				n: 2,
				x: 54.5,
				y: 56,
				at: [49.5, 56],
				title: 'Sound for the stream',
				text: 'Each input has its own On, Off and arrow buttons for how loud it is in the stream, separate from the room. AFV means its sound comes on only while its picture is showing.'
			},
			{
				n: 3,
				x: 64.8,
				y: 94,
				at: [64.8, 86.5],
				title: 'Cut',
				text: 'Swaps to the shot lined up next at once, in a blink.'
			},
			{
				n: 4,
				x: 77.2,
				y: 94,
				at: [77.2, 86.5],
				key: true,
				title: 'Auto',
				text: 'Swaps to the shot lined up next with a soft fade, using the effect and time lit above it. Most changes on a Sunday are this one button: line up the next shot, then press Auto.'
			},
			{
				n: 5,
				x: 89.4,
				y: 94,
				at: [89.4, 86.5],
				title: 'Fade to black',
				text: 'FTB fades the stream to black, for the very end. Press it again to come back.'
			},
			{
				n: 6,
				x: 84,
				y: 7,
				at: [91.5, 20],
				title: 'On air',
				text: 'ON AIR starts the stream and stays lit red while it is live; Off under it stops it. REC beside it does the same for the recording.'
			}
		]
	}
];
