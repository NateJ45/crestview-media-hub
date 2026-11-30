// "Find the control" (README "Sound desk trainer", DESIGN.md "Sound desk trainer"): the desk
// trainer's Check yourself mode. A prompt names a job to do in plain words, as a volunteer
// meets it on a Sunday, and the learner finds the control on the picture or in the list.
// Original situations in our own words, generic to a digital desk of the booth's type on its
// current firmware (any input can reach any channel, so nothing here ties a socket to a
// channel). Nothing about this church's own wiring, names, network or logins. The words stay
// under the trainer's "Being checked" mark with the rest (`deskTrainerChecked`).
// Pure: no bindings, no clock, no Math.random (a round is repeatable from its seed).
import { DESK_CONTROLS, controlByKey, type DeskViewId } from '#lib/content/desk-controls.js';
import { controlBox, type Box, type ControlMap } from '#lib/desk.js';
import { clampScore, passed, shuffled } from './drills.js';

export interface FindPrompt {
	/** Stable id (kept if the wording changes). */
	id: string;
	/** The situation, one sentence. */
	situation: string;
	/** Control keys (desk-controls.ts) that count as right; the first is the one shown. */
	answers: readonly string[];
	/** One sentence shown after answering. */
	why: string;
}

const p = (id: string, situation: string, answers: string[], why: string): FindPrompt => ({
	id,
	situation,
	answers,
	why
});

export const FIND_PROMPTS: readonly FindPrompt[] = [
	// Gain, fader and mute: the three a volunteer touches most.
	p(
		'gain-weak',
		"At sound check, the pastor's mic barely lights its channel meter, even when they speak up.",
		['gain'],
		'Gain sets how strong the mic comes into the desk, so a weak signal at sound check is fixed there, not with the fader.'
	),
	p(
		'gain-hot',
		"At sound check, a singer's loudest notes light the top light on their channel meter.",
		['gain'],
		'The top light means the signal is too strong coming in, and turning the gain down is what clears it.'
	),
	p(
		'fader-quiet',
		'Halfway through the sermon, the pastor sounds a little quiet in the room.',
		['fader'],
		'During a service loudness is the job of the fader: a small, slow push, with the gain left where sound check put it.'
	),
	p(
		'fader-buried',
		'The band starts a quiet song and the lead singer is being buried by the instruments.',
		['fader'],
		"Bring the singer's fader up a little, or the loudest instrument's down: small, slow moves while you listen."
	),
	p(
		'mute-reader',
		'Someone walks up to read, and the mute button on their channel is still lit.',
		['mute'],
		'A lit mute button means the channel is off, so press it just before they speak.'
	),
	p(
		'mute-after',
		'The reader has sat down and their mic is picking up page turns and coughs.',
		['mute', 'fader'],
		'Muting the channel is the quick way, and pulling its fader right down does the same job more gently.'
	),
	p(
		'mute-silent',
		'A channel meter is moving and its fader is up, but that mic cannot be heard in the room.',
		['mute', 'mute-groups'],
		'Look for a lit mute first: on the channel itself, or on a mute group that includes it.'
	),

	// Finding your way round the strips.
	p(
		'select-eq',
		"You want to adjust the tone of the pastor's mic, so the knobs at the back left must work on that channel.",
		['select'],
		'Select picks the channel that the knobs at the back left and the screen work on.'
	),
	p(
		'meter-signal',
		'A mic seems silent and you want to see whether any sound is reaching its channel at all.',
		['meter'],
		'The channel meter lights with the signal coming in, so a dark meter says the problem is before the desk.'
	),
	p(
		'solo-buzz',
		'There is a buzz somewhere in the mix and you want to listen to one channel on its own, without the room hearing any change.',
		['solo'],
		'Solo puts one channel in your headphones and leaves what the room hears alone; press it again when you are done.'
	),
	p(
		'solo-piano',
		'You want to hear just the piano in your headphones, to check it sounds right.',
		['solo'],
		'Solo lets you hear one channel on its own in the headphones without changing the mix in the room.'
	),
	p(
		'name-whose',
		'You are about to push a fader up and want to be sure whose mic it is.',
		['name-screen'],
		'The name screen on each strip shows what is on that fader, so read it before you move anything.'
	),
	p(
		'layers-missing',
		'The channel you need is not on any of the sixteen faders in front of you.',
		['layers'],
		'The layer buttons change which channels the sixteen faders control, so press one and read the name screens.'
	),
	p(
		'layers-aux',
		'You need the fader for a laptop that is plugged into an aux input.',
		['layers'],
		'The aux inputs have a layer of their own, reached with the layer buttons.'
	),

	// The knobs for the selected channel.
	p(
		'low-cut-rumble',
		'A speech mic is picking up deep rumble and thumps from the stage floor.',
		['low-cut'],
		'Low cut takes away the deep rumble below the frequency it is set to and leaves the voice alone.'
	),
	p(
		'gate-spill',
		'A drum mic adds hiss and spill whenever nobody is playing, and a coordinator asks you to tidy it up.',
		['gate'],
		'A gate closes the channel when its sound drops below the threshold, so it stays quiet between hits.'
	),
	p(
		'comp-uneven',
		'A singer swings from very quiet to very loud, and a coordinator asks you to even them out.',
		['compressor'],
		'A compressor turns down the loudest moments, so the voice sits more evenly in the mix.'
	),
	p(
		'eq-gain-boomy',
		'A voice sounds boomy; you have picked the low mid band and now want to turn that band down.',
		['eq-gain'],
		'EQ gain boosts or cuts the chosen band, and a small cut is the first thing to try.'
	),
	p(
		'eq-band-top',
		'The EQ knobs are changing the bass, but the trouble is in the bright top end of the voice.',
		['eq-band'],
		'The band buttons choose which of the four tone bands the EQ knobs change.'
	),
	p(
		'bus-sends-monitor',
		'A singer points at their stage monitor and asks to hear more of themselves.',
		['bus-sends'],
		'The bus sends set how much of the selected channel goes to other mixes, such as a stage monitor.'
	),
	p(
		'pan-side',
		'A coordinator asks you to move a guitar slightly to one side of the main mix.',
		['pan'],
		'Pan places the selected channel to the left or right in the main stereo mix.'
	),
	p(
		'phantom-condenser',
		'A coordinator tells you a new condenser mic needs power sent up its cable.',
		['phantom'],
		'The 48V button sends phantom power up the cable; pull that fader down first so the speakers do not thump.'
	),

	// The right-hand side.
	p(
		'dca-singers',
		'All the singers need to come down a little together, and a coordinator has set them up as one group.',
		['bus-dca'],
		'A DCA fader moves a whole group of channels up or down together.'
	),
	p(
		'mute-groups-band',
		'The band has finished, and every band mic needs switching off at once, the way the coordinator set it up.',
		['mute-groups'],
		'A mute group button mutes a whole set of channels with one press.'
	),
	p(
		'main-loud',
		'The whole room is too loud, every voice and instrument alike.',
		['main'],
		'The main fader sets the level of the whole mix going to the room, so move it slowly.'
	),
	p(
		'phones-loud',
		'You solo a channel and it is far too loud in your headphones.',
		['headphones'],
		'The headphones level sets how loud your headphones are, including anything you solo.'
	),
	p(
		'scenes-sunday',
		'Before the service, a coordinator asks you to load the Sunday setup for the whole desk.',
		['scenes'],
		'A scene holds the whole setup of the desk, which is why it is loaded before a service and never during one.'
	),

	// On the back.
	p(
		'inputs-cable',
		'A wired mic is silent, and you want to check its cable is pushed in at the desk until it clicks.',
		['mic-inputs'],
		'The mic cables plug into the inputs on the back; check the cable is seated, but do not move it to another socket.'
	),
	p(
		'aes50-stagebox',
		'Every channel that comes from the stage box has gone silent at the same moment.',
		['aes50'],
		'A stage box reaches the desk through one AES50 cable, so everything on it goes quiet if that cable comes out.'
	),
	p(
		'network-tablet',
		'The tablet that was mixing from the back of the room has dropped off the desk, and a coordinator asks you to check the socket on the desk.',
		['network'],
		'A tablet or laptop controls the desk through the network port, so that cable must stay plugged in.'
	)
];

export const PROMPTS_PER_ROUND = 6;

export const promptById = (id: string) => FIND_PROMPTS.find((q) => q.id === id);

/**
 * One round: up to six prompts, drawn so that no control is a right answer twice (the answer to
 * one prompt never gives away another). The same seed always gives the same round.
 */
export function buildRound(
	seed: number,
	prompts: readonly FindPrompt[] = FIND_PROMPTS,
	size = PROMPTS_PER_ROUND
): FindPrompt[] {
	const out: FindPrompt[] = [];
	const used = new Set<string>();
	for (const q of shuffled(prompts, seed)) {
		if (q.answers.some((a) => used.has(a))) continue;
		out.push(q);
		for (const a of q.answers) used.add(a);
		if (out.length === size) break;
	}
	return out;
}

/** Is this control one of the honest answers? */
export const isRight = (prompt: FindPrompt, key: string | null | undefined): boolean =>
	!!key && prompt.answers.includes(key);

/**
 * The drill's pictures. On a phone the taught controls of a whole view sit closer together than
 * a fingertip, so each prompt is asked on a "frame": one view cropped to a small family of
 * controls, where every one of them has room for a 44px hit area of its own. Only a frame's
 * own controls can be tapped on it; the list always offers all of them.
 */
export interface FindFrame {
	id: string;
	view: DeskViewId;
	/** Control keys that can be tapped on this frame. */
	keys: readonly string[];
	/** The cropped picture's text alternative. */
	alt: string;
}

export const FIND_FRAMES: readonly FindFrame[] = [
	{
		id: 'preamp',
		view: 'closeup-channel-strip-section',
		keys: ['gain', 'phantom', 'low-cut', 'gate', 'compressor', 'select'],
		alt: 'A close look at the left of the knobs for the selected channel: gain with the phantom power button, low cut, gate and compressor, above the first Select button.'
	},
	{
		id: 'eq',
		view: 'closeup-channel-strip-section',
		keys: ['eq-band', 'eq-freq', 'eq-gain', 'eq-width', 'bus-sends', 'pan'],
		alt: 'A close look at the right of the knobs for the selected channel: the four EQ band buttons with the width, frequency and gain knobs, then the four bus send knobs and pan.'
	},
	{
		id: 'strip',
		view: 'closeup-faders',
		keys: ['meter', 'solo', 'name-screen', 'mute'],
		alt: 'A close look at the top of the first channel strip: its meter, then the solo button, the name screen and the mute button above the fader.'
	},
	{
		id: 'faders',
		view: 'closeup-faders',
		keys: ['fader', 'layers'],
		alt: 'A close look at the first channel faders, with the four layer buttons on their left.'
	},
	{
		id: 'screen',
		view: 'top-down',
		keys: ['screen', 'screen-knobs', 'scenes', 'headphones'],
		alt: 'The middle of the desk from above: the screen with six knobs under it, the scene buttons and the headphones knob.'
	},
	{
		id: 'right',
		view: 'top-down',
		keys: ['bus-dca', 'mute-groups', 'main'],
		alt: 'The right-hand end of the desk from above: eight group faders, the mute group buttons and the main fader.'
	},
	{
		id: 'rear',
		view: 'rear-panel',
		keys: ['mic-inputs', 'outputs'],
		alt: 'The back of the desk: the outputs on the left and the thirty-two microphone inputs in two rows.'
	},
	{
		id: 'sockets',
		view: 'rear-panel',
		keys: ['aes50', 'network'],
		alt: 'The lower row of sockets on the back of the desk, with the network port and the two AES50 ports.'
	}
];

/** The frame a prompt is asked on: the one that can show its first answer. */
export const frameFor = (prompt: FindPrompt): FindFrame =>
	FIND_FRAMES.find((f) => f.keys.includes(prompt.answers[0])) ?? FIND_FRAMES[0];

/** The pictures are 3:2 (1600 x 1067); a crop is a box in fractions of one, plus its shape. */
const PIC_W = 1600;
const PIC_H = 1067;
/** A frame is never narrower than this (tall, for a channel strip) or wider (the picture's own). */
export const FRAME_ASPECT = { min: 0.6, max: 1.5 } as const;

export interface Crop extends Box {
	/** Width over height of the cropped picture as drawn. */
	aspect: number;
}

const idsOf = (key: string) => controlByKey(key)?.ids ?? [];

/**
 * The part of a view a frame shows: the box round its controls with a little air, grown to a
 * shape between tall and the picture's own, and kept inside the picture. Null when the map
 * shows none of the frame's controls in that view (the drill then runs from the list alone).
 */
export function cropFor(frame: FindFrame, map: ControlMap): Crop | null {
	const boxes = frame.keys
		.map((k) => controlBox(idsOf(k), map, frame.view))
		.filter((b): b is Box => b !== null);
	if (!boxes.length) return null;
	const pad = 0.03;
	const x0 = Math.min(...boxes.map((b) => b.x)) - pad;
	const x1 = Math.max(...boxes.map((b) => b.x + b.w)) + pad;
	const y0 = Math.min(...boxes.map((b) => b.y)) - pad * 1.5;
	const y1 = Math.max(...boxes.map((b) => b.y + b.h)) + pad * 1.5;
	let w = (x1 - x0) * PIC_W;
	let h = (y1 - y0) * PIC_H;
	const aspect = Math.min(FRAME_ASPECT.max, Math.max(FRAME_ASPECT.min, w / h));
	if (w / h < aspect) w = h * aspect;
	else h = w / aspect;
	// Never bigger than the picture; keep the shape.
	const fit = Math.min(1, PIC_W / w, PIC_H / h);
	w *= fit;
	h *= fit;
	const fw = w / PIC_W;
	const fh = h / PIC_H;
	const x = Math.min(1 - fw, Math.max(0, (x0 + x1) / 2 - fw / 2));
	const y = Math.min(1 - fh, Math.max(0, (y0 + y1) / 2 - fh / 2));
	return { x, y, w: fw, h: fh, aspect };
}

/** A box of the whole picture, as fractions of the crop. */
export const inCrop = (box: Box, crop: Box): Box => ({
	x: (box.x - crop.x) / crop.w,
	y: (box.y - crop.y) / crop.h,
	w: box.w / crop.w,
	h: box.h / crop.h
});

/** What can be tapped on a frame: each of its controls the map shows, placed inside the crop. */
export function frameSpots(
	frame: FindFrame,
	map: ControlMap,
	crop: Box
): { key: string; box: Box }[] {
	return frame.keys.flatMap((key) => {
		const box = controlBox(idsOf(key), map, frame.view);
		return box ? [{ key, box: inCrop(box, crop) }] : [];
	});
}

const lowerFirst = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

/** "Mute", "Mute or Channel fader": the names of a prompt's right answers. */
export function answerNames(prompt: FindPrompt): string {
	const names = prompt.answers.map((a) => controlByKey(a)?.name ?? a);
	return names.length > 1
		? `${names.slice(0, -1).join(', ')} or ${names[names.length - 1]}`
		: (names[0] ?? '');
}

/**
 * The calm line for a pick that was not the one: what the picked control does instead (the
 * Explore words, so the two never disagree), then where to look. Never "wrong".
 */
export function missLine(prompt: FindPrompt, picked: string): string {
	const d = controlByKey(picked);
	const back = `For this job, look at ${answerNames(prompt)}.`;
	return d ? `That was ${d.name}: ${lowerFirst(d.does)} ${back}` : back;
}

/** One entry per prompt answered: true when the first pick was right. */
export function scoreFinds(found: readonly boolean[]) {
	const first = found.filter(Boolean).length;
	const score = found.length ? clampScore((first / found.length) * 100) : 0;
	return {
		first,
		of: found.length,
		score,
		clean: found.length > 0 && first === found.length,
		passed: passed(score)
	};
}

/** Every taught control that no prompt asks for (kept short on purpose; the spec lists them). */
export const unasked = (): string[] =>
	DESK_CONTROLS.map((d) => d.key).filter((k) => !FIND_PROMPTS.some((q) => q.answers.includes(k)));
