// "Fix the cut" (Video): a drawn edit timeline for a short recap with one clip that would let
// it down. Tap that clip. Every clip is also written out in words (what it shows, how long,
// what you hear, captions), so the problem can be found without seeing the drawing. Generic
// clips, no real footage or names. Pure.
import { clampScore, passed, shuffled } from './drills.js';
import type { Shot } from './questions.js';

export interface Clip {
	id: string;
	/** What it shows, in a few words. */
	label: string;
	shot: Shot;
	/** Length in seconds. */
	secs: number;
	/** What you hear under it. */
	audio: 'speech' | 'music' | 'room';
	/** Spoken words shown on the picture. */
	captions?: boolean;
}

export interface Timeline {
	id: string;
	/** The brief the clip was cut for. */
	brief: string;
	clips: readonly Clip[];
	/** The clip that lets it down. */
	answer: string;
	/** Why, once found. */
	explain: string;
}

const c = (
	id: string,
	label: string,
	shot: Omit<Shot, 'alt'>,
	secs: number,
	audio: Clip['audio'],
	captions = false
): Clip => ({ id, label, shot: { ...shot, alt: label }, secs, audio, captions });

const MUTED = 'A short recap for a phone feed. Most people watch with the sound off.';

export const TIMELINES: readonly Timeline[] = [
	{
		id: 'jump',
		brief: MUTED,
		clips: [
			c('a', 'Room singing', { size: 'mid', subject: 'singers' }, 4, 'music'),
			c('b', 'Wide of the room', { size: 'wide', subject: 'room' }, 5, 'music'),
			c('c', 'Speaker, mid shot', { size: 'mid', subject: 'speaker' }, 6, 'speech', true),
			c('d', 'Speaker, same mid shot', { size: 'mid', subject: 'speaker' }, 5, 'speech', true),
			c('e', 'Join us next Sunday', { size: 'wide', subject: 'title' }, 4, 'music')
		],
		answer: 'd',
		explain:
			'Two cuts of the same shot back to back make the picture jump. Change the shot size (go to a close-up) or put another moment between them.'
	},
	{
		id: 'no-captions',
		brief: MUTED,
		clips: [
			c('a', 'Band, close', { size: 'close', subject: 'band' }, 3, 'music'),
			c('b', 'Wide of the room', { size: 'wide', subject: 'room' }, 4, 'music'),
			c('c', 'Speaker, close', { size: 'close', subject: 'speaker' }, 8, 'speech'),
			c('d', 'Hands and bread', { size: 'detail', subject: 'hands' }, 3, 'music'),
			c('e', 'Join us next Sunday', { size: 'wide', subject: 'title' }, 4, 'music')
		],
		answer: 'c',
		explain:
			'The speaking clip has no captions. With the sound off, nobody gets those words. Add captions to every spoken line.'
	},
	{
		id: 'too-long',
		brief: MUTED,
		clips: [
			c('a', 'Room singing', { size: 'mid', subject: 'singers' }, 3, 'music'),
			c('b', 'Wide of the room, no movement', { size: 'wide', subject: 'empty' }, 16, 'room'),
			c('c', 'Speaker, close', { size: 'close', subject: 'speaker' }, 6, 'speech', true),
			c('d', 'Band, close', { size: 'close', subject: 'band' }, 4, 'music'),
			c('e', 'Join us next Sunday', { size: 'wide', subject: 'title' }, 4, 'music')
		],
		answer: 'b',
		explain:
			'Sixteen seconds of a still wide is most of the clip with nothing happening. Trim it to two or three seconds.'
	},
	{
		id: 'soft',
		brief: MUTED,
		clips: [
			c('a', 'Room singing', { size: 'mid', subject: 'singers' }, 4, 'music'),
			c('b', 'Speaker, mid shot', { size: 'mid', subject: 'speaker' }, 6, 'speech', true),
			c('c', 'Band, shaky and soft', { size: 'close', subject: 'band', blur: true }, 4, 'music'),
			c('d', 'Hands and bread', { size: 'detail', subject: 'hands' }, 3, 'music'),
			c('e', 'Join us next Sunday', { size: 'wide', subject: 'title' }, 4, 'music')
		],
		answer: 'c',
		explain:
			'A shaky, soft clip pulls people out of it. Swap in a steadier moment; next time, hold still for a few seconds either side of the moment.'
	},
	{
		id: 'slow-open',
		brief: MUTED,
		clips: [
			c('a', 'Title card, church name', { size: 'wide', subject: 'title' }, 6, 'music'),
			c('b', 'Room singing', { size: 'mid', subject: 'singers' }, 4, 'music'),
			c('c', 'Speaker, close', { size: 'close', subject: 'speaker' }, 6, 'speech', true),
			c('d', 'Band, close', { size: 'close', subject: 'band' }, 4, 'music'),
			c('e', 'Join us next Sunday', { size: 'wide', subject: 'title' }, 4, 'music')
		],
		answer: 'a',
		explain:
			'Six seconds of a title card is where people scroll away. Open on the best moment and save the name for the end card.'
	},
	{
		id: 'child-close',
		brief: MUTED,
		clips: [
			c('a', 'Room singing', { size: 'mid', subject: 'singers' }, 4, 'music'),
			c('b', 'Wide of the room', { size: 'wide', subject: 'room' }, 4, 'music'),
			c('c', 'A child, face close up', { size: 'close', subject: 'child' }, 3, 'room'),
			c('d', 'Speaker, close', { size: 'close', subject: 'speaker' }, 6, 'speech', true),
			c('e', 'Join us next Sunday', { size: 'wide', subject: 'title' }, 4, 'music')
		],
		answer: 'c',
		explain:
			'A child close up needs their family’s yes first, and this recap does not have it. Take the clip out, or use a wide where nobody is the face of the shot.'
	},
	{
		id: 'tilted',
		brief: MUTED,
		clips: [
			c('a', 'Band, close', { size: 'close', subject: 'band' }, 3, 'music'),
			c('b', 'Wide of the room, leaning', { size: 'wide', subject: 'room', tilt: 6 }, 4, 'music'),
			c('c', 'Speaker, mid shot', { size: 'mid', subject: 'speaker' }, 6, 'speech', true),
			c('d', 'Room singing', { size: 'mid', subject: 'singers' }, 4, 'music'),
			c('e', 'Join us next Sunday', { size: 'wide', subject: 'title' }, 4, 'music')
		],
		answer: 'b',
		explain:
			'The wide leans. A tilted room looks like a mistake; straighten it in the edit (rotate and crop a little) or use another wide.'
	}
];

export const CUTS_PER_ROUND = 4;

export const cutRound = (seed: number): Timeline[] =>
	shuffled(TIMELINES, seed).slice(0, CUTS_PER_ROUND);

export const totalSecs = (t: Pick<Timeline, 'clips'>): number =>
	t.clips.reduce((n, x) => n + x.secs, 0);

/** The clip in words, for the list and screen readers. */
export const clipWords = (x: Clip): string =>
	`${x.label}, ${x.secs} seconds, ${x.audio === 'speech' ? 'someone speaking' : x.audio === 'music' ? 'music' : 'room sound'}${x.audio === 'speech' ? (x.captions ? ', captions on' : ', no captions') : ''}.`;

/** One entry per timeline: how many taps it took. First 100, second 50, later 25. */
export function scoreCuts(tries: readonly number[]) {
	const score = tries.length
		? clampScore(tries.reduce((n, t) => n + (t === 1 ? 100 : t === 2 ? 50 : 25), 0) / tries.length)
		: 0;
	return { score, clean: tries.length > 0 && tries.every((t) => t === 1), passed: passed(score) };
}
