// Practice drills (docs/REFERENCE.md "Practice", DESIGN.md "Practice drills"): the registry and the shared
// scoring words. Original warm-ups for real booth skills. Opt in only: nothing asks anyone to
// play, there is no daily goal and no streak. Pure, no bindings.
import type { GameHue } from '#lib/xp.js';

export const DRILL_IDS = [
	'on-cue',
	'frame-it',
	'find-the-fault',
	'signal-path',
	'which-first',
	'find-the-control',
	'screens-on-cue',
	'stream-check',
	'dim-room',
	'shoot-or-skip',
	'fix-the-cut',
	'recap-clip',
	'on-air',
	'fix-or-flag',
	'trace-the-signal',
	'find-on-panel'
] as const;
export type DrillId = (typeof DRILL_IDS)[number];

export const isDrillId = (v: unknown): v is DrillId =>
	(DRILL_IDS as readonly unknown[]).includes(v);

/** A round at or above this passes (calmly worded; below it is just "keep going"). */
export const PASS_SCORE = 70;

export interface Drill {
	id: DrillId;
	title: string;
	/** The job words shown on the card. */
	job: string;
	/** A job path this drill sits beside; 'all' shows on every path. */
	paths: readonly string[];
	/** The one real booth skill. */
	skill: string;
	icon: 'slides' | 'camera' | 'mic' | 'route' | 'live' | 'target' | 'image' | 'video' | 'flag';
	hue: GameHue;
	/** How it is played, in one line. */
	how: string;
	/** The described alternative: what the screen shows, for someone who cannot see or time it. */
	words: string;
	/** Where it is played, when that is not its own page under Practice. */
	href?: string;
}

export const DRILLS: readonly Drill[] = [
	{
		id: 'on-cue',
		title: 'On cue',
		job: 'ProPresenter',
		paths: ['pro'],
		skill: 'Move the slide just before the next line starts.',
		icon: 'slides',
		hue: 'iris',
		how: 'Words light up as they are sung. Press Next slide a little before the line ends.',
		words:
			'Each line of words is highlighted one word at a time. Move to the next slide while the last words of the line are being sung. Learn mode lets you step through the words yourself with no clock.'
	},
	{
		id: 'frame-it',
		title: 'Frame it',
		job: 'Camera',
		paths: ['camera', 'photo', 'video'],
		skill: 'Headroom, lead room, thirds and a level horizon.',
		icon: 'camera',
		hue: 'sky',
		how: 'Move, zoom and level the frame on a drawn scene, then check it. No clock.',
		words:
			'A drawn stage with a speaker or a group. You move a rectangle over it, make it bigger or smaller and straighten it. Every check is also written in words, for example "headroom: a little too much".'
	},
	{
		id: 'find-the-fault',
		title: 'Find the fault',
		job: 'Sound',
		paths: ['sound'],
		skill: 'Read a desk and find why something is silent.',
		icon: 'mic',
		hue: 'orchid',
		how: 'Read the symptom, then tap the control on the desk that explains it. No clock.',
		words:
			'A simplified mixing desk: five channels with a mute button, a fader and a meter, a layer switch, a sends-on-faders button and a main fader. The state of every control is also listed in words.'
	},
	{
		id: 'signal-path',
		title: 'Signal path',
		job: 'All jobs',
		paths: ['sound', 'pro', 'stream', 'camera', 'photo', 'video'],
		skill: 'Know the order a signal travels, so you know where to look.',
		icon: 'route',
		hue: 'bronze',
		how: 'Put the stages in order by dragging or with the arrow buttons, then check. No clock.',
		words:
			'A list of stages in the wrong order. Move them with the up and down buttons until they run from the start of the signal to its end.'
	},
	{
		id: 'which-first',
		title: 'Which first?',
		job: 'Stream and first checks',
		paths: ['stream', 'sound'],
		skill: 'Pick the quickest, most likely check before anything else.',
		icon: 'live',
		hue: 'gold',
		how: 'Read what is wrong and pick the check you would do first. No clock.',
		words: 'A symptom and four possible checks. Choose the one to do first.'
	},
	{
		// The sound desk trainer's Check yourself mode (src/lib/practice/find-control.ts).
		id: 'find-the-control',
		title: 'Find the control',
		job: 'Sound desk',
		paths: ['sound'],
		skill: 'Know which control on the desk does the job in front of you.',
		icon: 'target',
		hue: 'orchid',
		how: 'Read what needs doing, then tap the control on the picture or pick it from the list. Six a round, no clock.',
		words:
			'A sentence describes a moment on a Sunday. Under the picture is a list of every control on the desk, grouped by where it sits: choose the one you would reach for, then read why.',
		href: '/my/learn/desk?mode=check'
	},
	{
		id: 'screens-on-cue',
		title: 'Screens on cue',
		job: 'ProPresenter',
		paths: ['pro'],
		skill: 'Know what to press when the service does something unexpected.',
		icon: 'slides',
		hue: 'iris',
		how: 'Read what is happening in the service and pick what you would press. No clock.',
		words:
			'A moment from a service, such as the band repeating a chorus, and four things you could press. Every choice says in words what the screens would then show.'
	},
	{
		id: 'stream-check',
		title: 'Stream check',
		job: 'Stream and Camera',
		paths: ['stream', 'camera'],
		skill: 'Know what to check, in what order, and which shot fits.',
		icon: 'live',
		hue: 'sky',
		how: 'Five short questions on going live, sound at home and shots. No clock.',
		words:
			'Five questions about the stream. Most have four answers to pick from; one asks you to put steps in order with up and down buttons.'
	},
	{
		id: 'dim-room',
		title: 'Dim room',
		job: 'Photo',
		paths: ['photo'],
		skill: 'Set shutter, aperture and ISO for a dim church.',
		icon: 'camera',
		hue: 'gold',
		how: 'Set the three dials for the moment, take the shot and read what it got. No clock.',
		words:
			'A drawn moment in a dim room and three settings, each with minus and plus buttons: shutter speed, aperture and ISO. Take the shot and every result is written in words: brightness, movement, grain and, for a group, the back row.'
	},
	{
		id: 'shoot-or-skip',
		title: 'Shoot or skip',
		job: 'Photo',
		paths: ['photo'],
		skill: 'Know which moments to shoot, how, and which to leave alone.',
		icon: 'image',
		hue: 'gold',
		how: 'Read the moment in the service and pick what you would do with the camera. No clock.',
		words:
			'A moment from a service, such as the room praying or a child reading, and four things you could do. Every choice says why once you have found the right one.'
	},
	{
		id: 'fix-the-cut',
		title: 'Fix the cut',
		job: 'Video',
		paths: ['video'],
		skill: 'Spot the clip that lets a recap down before it goes out.',
		icon: 'video',
		hue: 'slate',
		how: 'Read the brief, look along the drawn timeline and tap the clip with the problem. No clock.',
		words:
			'A short recap laid out as a row of clips. Each clip is also listed in words: what it shows, how long it runs, what you hear and whether it has captions. Pick the one that needs fixing.'
	},
	{
		id: 'recap-clip',
		title: 'Recap clip',
		job: 'Video',
		paths: ['video'],
		skill: 'Choose the opening, captions, length and shape of a Sunday recap.',
		icon: 'video',
		hue: 'slate',
		how: 'Five short questions on a recap for a phone feed, one of them an order. No clock.',
		words:
			'Five questions about making a short recap. Most have four answers to pick from, some with drawn frames that are also described in words; one asks you to put the shots in order with up and down buttons.'
	},
	{
		id: 'on-air',
		title: 'On air?',
		job: 'Camera',
		paths: ['camera'],
		skill: 'Read the tally lamp and know what you may do with the camera.',
		icon: 'live',
		hue: 'sky',
		how: 'Read the lamp (Live, Next or Off) and the moment, then pick what you would do. No clock.',
		words:
			'A camera tally lamp that says Live, Next or Off in words, a moment from the service and four things you could do with the camera.'
	},
	{
		id: 'fix-or-flag',
		title: 'Fix or flag',
		job: 'All jobs',
		paths: ['sound', 'pro', 'stream', 'camera', 'photo', 'video'],
		skill: 'Decide what to fix now, what can wait, and when to get help.',
		icon: 'flag',
		hue: 'bronze',
		how: 'Read what is not right and choose: fix it now, wait for a gap, get help or note it for after. No clock.',
		words:
			'Something is not right during a service. The same four choices every time, in the same order: fix it now, wait for a gap, get help now, or note it for after.'
	},
	{
		// Built from the live booth map at play time (src/lib/practice/trace-the-signal.ts).
		id: 'trace-the-signal',
		title: 'Trace the signal',
		job: 'Sound and stream',
		paths: ['sound', 'stream'],
		skill: 'Know which box feeds which, so you know where to look first.',
		icon: 'route',
		hue: 'sky',
		how: 'Read the question, then pick the box on the booth map that fits. Five a round, no clock.',
		words:
			'A question about one box on the booth map, such as which box feeds the streaming computer. Choose from three or four boxes by name, then read which cable joins the pair. It uses the map as it is drawn today.'
	},
	{
		// The panel trainers' Check yourself mode (src/lib/panels/find.ts).
		id: 'find-on-panel',
		title: 'Find it on the panel',
		job: 'Live switcher',
		paths: ['stream'],
		skill: 'Know which button on the live switcher does the job in front of you.',
		icon: 'target',
		hue: 'sky',
		how: 'Read what needs doing, then press the control on the drawing or pick it from the list. Six a round, no clock.',
		words:
			'A sentence describes a moment on a Sunday. Under the drawing of the switcher is a list of every control, grouped by where it sits: choose the one you would reach for, then read why.',
		href: '/my/learn/panels/atem-sdi-pro-iso?mode=find'
	}
];

/** Where a drill is played: its own page under Practice unless it names another. */
export const drillHref = (d: Pick<Drill, 'id' | 'href'>): string =>
	d.href ?? `/my/learn/practice/${d.id}`;

/** Every drill card has the same anatomy (DESIGN.md "Practice drills", "Trainers"). */
export interface DrillCard {
	id: DrillId;
	icon: Drill['icon'];
	hue: GameHue;
	name: string;
	job: string;
	line: string;
	href: string;
	action: string;
}

export const DRILL_ICONS: readonly Drill['icon'][] = [
	'slides',
	'camera',
	'mic',
	'route',
	'live',
	'target',
	'image',
	'video',
	'flag'
];

/**
 * The card for a drill: icon, name, job, one line and the action. Throws on a drill that lacks
 * a field the card needs, so a half-filled registry entry fails its test, never the page.
 */
export function drillCard(d: Drill): DrillCard {
	const missing = (['id', 'title', 'job', 'skill', 'how', 'words', 'hue'] as const).filter(
		(k) => typeof d[k] !== 'string' || !String(d[k]).trim()
	);
	if (!DRILL_ICONS.includes(d.icon)) missing.push('icon' as never);
	if (missing.length) throw new Error(`Drill ${d.id || '?'} is missing ${missing.join(', ')}`);
	return {
		id: d.id,
		icon: d.icon,
		hue: d.hue,
		name: d.title,
		job: d.job,
		line: d.skill,
		href: drillHref(d),
		action: 'Have a go'
	};
}

/**
 * How many columns the drill grid uses at middle and wide widths: the most that divide the
 * number of cards evenly, else that leave at least two on the last row, so no card is ever left
 * alone (eight: two, then four; fourteen: two, then four with two on the last row).
 */
export function drillColumns(n: number): { mid: number; wide: number } {
	const fit = (choices: number[]) =>
		choices.find((c) => n % c === 0) ?? choices.find((c) => n % c !== 1) ?? choices[0];
	return { mid: fit([2, 3]), wide: fit([4, 3, 5]) };
}

export const drillById = (id: string): Drill | undefined => DRILLS.find((d) => d.id === id);

export const drillsForPath = (job: string): Drill[] => DRILLS.filter((d) => d.paths.includes(job));

export const clampScore = (n: number): number =>
	Number.isFinite(n) ? Math.min(100, Math.max(0, Math.round(n))) : 0;

export const passed = (score: number): boolean => score >= PASS_SCORE;

/** Calm words for a result. Nothing here says failed. */
export function resultWords(score: number, clean: boolean): { title: string; line: string } {
	if (clean) return { title: 'Clean run', line: 'Every one just right.' };
	if (passed(score)) return { title: 'Nicely done', line: 'That is a good, steady round.' };
	return { title: 'Warmed up', line: 'Learn mode walks through it with no clock, any time.' };
}

/** A small deterministic shuffle (so a round is repeatable in tests and never uses Math.random there). */
export function shuffled<T>(items: readonly T[], seed: number): T[] {
	const out = [...items];
	// Mix the seed first: neighbouring seeds must not give neighbouring orders.
	let s = Math.abs(Math.floor(seed)) >>> 0;
	const next = () => {
		s = (s + 0x6d2b79f5) >>> 0;
		let t = Math.imul(s ^ (s >>> 15), 1 | s);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return (t ^ (t >>> 14)) >>> 0;
	};
	for (let i = out.length - 1; i > 0; i--) {
		const j = next() % (i + 1);
		[out[i], out[j]] = [out[j], out[i]];
	}
	return out;
}
