// "Recap clip" (Video): the choices behind a short Sunday recap for a phone feed. Opening
// shot, captions, length, shape, music under words, and one "put the shots in order". Original
// wording, drawn frames only, no names. Pure.
import { shuffled } from './drills.js';
import {
	asChoice,
	asOrder,
	type OrderData,
	type PickData,
	type PickQuestion
} from './questions.js';

export const RECAP_PER_ROUND = 5;

export const RECAP_BANK: readonly PickData[] = [
	{
		id: 'opener',
		prompt: 'Which shot should open the recap?',
		options: [
			{
				text: 'The room singing, close and moving',
				shot: { size: 'mid', subject: 'singers', alt: 'People singing, filling the frame.' }
			},
			{
				text: 'The title card with the church name',
				shot: { size: 'wide', subject: 'title', alt: 'A plain title card.' }
			},
			{
				text: 'The empty room before anyone arrived',
				shot: { size: 'wide', subject: 'empty', alt: 'Empty rows of seats.' }
			},
			{
				text: 'A slow wide of the building outside',
				shot: { size: 'wide', subject: 'room', dark: true, alt: 'A dark, distant wide.' }
			}
		],
		answer: 0,
		why: 'People decide in the first second or two whether to keep watching. Open on life and movement; the name can come at the end.'
	},
	{
		id: 'muted',
		prompt: 'Most people will watch this on a phone with the sound off. What do you add?',
		options: [
			{ text: 'Captions on the picture for every spoken line' },
			{ text: 'Louder music' },
			{ text: 'A note saying "turn your sound on"' },
			{ text: 'Nothing: the pictures are enough' }
		],
		answer: 0,
		why: 'With the sound off, the words only reach people as captions. Keep them short, large and away from faces.'
	},
	{
		id: 'caption-kids',
		prompt: 'Which post caption goes with a clip of the youth band?',
		options: [
			{ text: 'Our youth band led worship this morning. Join us next Sunday!' },
			{ text: 'Thanks to each player, by full name and age' },
			{ text: 'Untitled clip' },
			{ text: 'Tag every player so their friends see it' }
		],
		answer: 0,
		why: "Say what happened and invite people. Never name or tag young people: their names stay off the church's posts."
	},
	{
		id: 'length',
		prompt: 'How long should a recap for a phone feed be?',
		options: [
			{ text: 'About 30 to 60 seconds' },
			{ text: 'About five minutes' },
			{ text: 'As long as the service' },
			{ text: 'Under three seconds' }
		],
		answer: 0,
		why: 'Short enough to watch to the end, long enough for a few moments and an invitation. The full service lives on the stream.'
	},
	{
		id: 'shape',
		prompt: 'The recap is for a phone feed. Which shape?',
		options: [
			{ text: 'Upright (9:16), with the subject kept to the middle' },
			{ text: 'Wide (16:9), the same as the stream' },
			{ text: 'Square, with black bars above and below' },
			{ text: 'Whatever the camera was set to' }
		],
		answer: 0,
		why: 'An upright clip fills a phone screen. Keep faces and captions in the middle so nothing is hidden behind the app buttons.'
	},
	{
		id: 'music-under',
		prompt: 'Music plays under a line from the talk. What do you do with it?',
		options: [
			{ text: 'Bring the music down while the person speaks' },
			{ text: 'Keep the music at full level' },
			{ text: 'Cut the speaking line instead' },
			{ text: 'Speed the line up to fit the beat' }
		],
		answer: 0,
		why: 'Words first. Dip the music under speech and bring it back up after, so nobody strains to hear.'
	},
	{
		id: 'shaky',
		prompt: 'Your favourite moment is shaky and soft. What now?',
		options: [
			{ text: 'Use a steadier, sharper moment instead' },
			{ text: 'Use it anyway: it is the best moment' },
			{ text: 'Use it twice so people notice it' },
			{ text: 'Slow it right down' }
		],
		answer: 0,
		why: 'A soft, shaky clip pulls people out of it. Pick the steady one and save the lesson for next time: hold the camera still for a few seconds before and after.'
	}
];

export const RECAP_ORDER: OrderData = {
	id: 'recap-shape',
	prompt: 'Put the recap in an order that works.',
	steps: [
		'The best moment (the hook)',
		'A wide that says where we are',
		'Two or three moments from the morning',
		'When and where to join next'
	],
	why: 'Hook first, then where, then what happened, then the invitation. Ending on "join us" gives people something to do.'
};

/** Four choice questions and the order question, mixed. */
export function recapRound(seed: number): PickQuestion[] {
	const choices = shuffled(RECAP_BANK, seed)
		.slice(0, RECAP_PER_ROUND - 1)
		.map((q, i) => asChoice(q, seed + i * 7 + 3));
	return shuffled([...choices, asOrder(RECAP_ORDER, seed + 2)], seed + 9);
}
