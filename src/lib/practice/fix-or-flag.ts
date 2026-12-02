// "Fix or flag" (all jobs): something is not right during a service. Fix it now, wait for a
// gap, get help, or note it for after? The four choices are the same every time and stay in
// the same order, so the decision is the thing practised. Original, generic moments. Pure.
import { choiceRound, type PickData, type PickOption, type PickQuestion } from './questions.js';

export const FLAG_PER_ROUND = 5;

export const FLAG_CHOICES: readonly PickOption[] = [
	{ text: 'Fix it now' },
	{ text: 'Wait for a gap, then fix it' },
	{ text: 'Get help now' },
	{ text: 'Note it for after' }
];

const NOW = 0;
const GAP = 1;
const HELP = 2;
const AFTER = 3;

const q = (id: string, prompt: string, answer: number, why: string): PickData => ({
	id,
	prompt,
	options: FLAG_CHOICES,
	answer,
	why
});

export const FLAG_BANK: readonly PickData[] = [
	q(
		'muted-mic',
		'The speaker starts talking and their mic is still muted.',
		NOW,
		'Every second counts and the fix is one press. Do it now; nobody minds a sentence missed as much as a whole minute.'
	),
	q(
		'behind',
		'The words on the screen are a line behind the singing.',
		NOW,
		'Catch up straight away, one slide at a time. People are reading right now.'
	),
	q(
		'wrong-countdown',
		'The countdown queued for five minutes from now is last week’s.',
		NOW,
		'It has not played yet, so fixing it now costs nothing and saves a muddle on screen.'
	),
	q(
		'eq-tweak',
		'A voice sounds a little dull and you would like to adjust its tone, but the room is praying.',
		GAP,
		'It is not broken, just not perfect. A change during a quiet prayer is easy to hear; make it when the next song starts.'
	),
	q(
		'battery',
		'A spare handheld mic shows one bar of battery, and it is needed in twenty minutes.',
		GAP,
		'There is time. Swap it during a song or a reading, when nobody is using it and nobody is listening for it.'
	),
	q(
		'hum',
		'A hum starts in the room speakers in the middle of the talk, and you cannot tell where from.',
		HELP,
		'Guessing at controls live can make it worse. Get the person who knows the system, and keep everything else as it is.'
	),
	q(
		'smell',
		'You notice a hot, burning smell near the equipment rack.',
		HELP,
		'Safety before the service. Get help straight away, and do not touch anything that might be hot.'
	),
	q(
		'warning',
		'The projector shows a lamp warning, but the picture is still bright.',
		AFTER,
		'It still works today. Write it down so a coordinator can sort it before it becomes a problem.'
	),
	q(
		'file-request',
		'During the service, someone asks you for a copy of last week’s video.',
		AFTER,
		'Your job right now is the service. Take a note of what they need and come back to it afterwards.'
	),
	q(
		'loose-cable',
		'Before the service, a cable is lying across the aisle where people will walk.',
		NOW,
		'Someone could trip. Move or tape it now, before people come in.'
	)
];

export const flagRound = (seed: number): PickQuestion[] =>
	choiceRound(FLAG_BANK, seed, FLAG_PER_ROUND, true);
