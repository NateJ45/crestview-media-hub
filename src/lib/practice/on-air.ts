// "On air?" (Camera): the tally lamp says whether your picture is Live, Next or Off, and that
// decides what you may do with the camera. Original moments, no real kit or names. Pure.
import { choiceRound, type PickData, type PickQuestion } from './questions.js';

export const ON_AIR_PER_ROUND = 5;

export const ON_AIR_BANK: readonly PickData[] = [
	{
		id: 'drift',
		tally: 'live',
		prompt: 'The speaker takes two steps and is drifting to the edge of your frame.',
		options: [
			{ text: 'A slow, smooth follow to keep them in' },
			{ text: 'A quick snap back to the middle' },
			{ text: 'Zoom right out to be safe' },
			{ text: 'Hold still and let them walk out' }
		],
		answer: 0,
		why: 'On air, small and slow is the rule. A gentle follow looks deliberate; a snap or a jump in zoom is the thing people notice.'
	},
	{
		id: 'reframe',
		tally: 'live',
		prompt: 'You would like a tighter shot than the one you have.',
		options: [
			{ text: 'Hold it, and change once the director cuts away' },
			{ text: 'Zoom in now while it is on' },
			{ text: 'Tell the director to cut to you again later' },
			{ text: 'Reframe quickly; nobody will notice' }
		],
		answer: 0,
		why: 'While your lamp says Live, everyone at home sees every move. Wait for the cut, then set the new shot.'
	},
	{
		id: 'walk-past',
		tally: 'live',
		prompt: 'Someone walks right in front of your lens.',
		options: [
			{ text: 'Hold steady: the director can cut away' },
			{ text: 'Pan to dodge them' },
			{ text: 'Zoom out so they look smaller' },
			{ text: 'Wave them out of the way' }
		],
		answer: 0,
		why: 'Chasing round them makes it worse. A steady shot with someone passing is normal, and the director has other cameras.'
	},
	{
		id: 'off-next-song',
		tally: 'off',
		prompt: 'Your camera is not in use and the next song starts in a minute.',
		options: [
			{ text: 'Set your next shot now: frame, focus and level' },
			{ text: 'Wait until the director asks' },
			{ text: 'Leave it on the last shot' },
			{ text: 'Point it at the floor to rest it' }
		],
		answer: 0,
		why: 'Off is your time to get ready. A camera that is already framed and sharp is the one the director can use.'
	},
	{
		id: 'next-reader',
		tally: 'next',
		prompt: 'Your camera is lined up next, and the director asks for the reader.',
		options: [
			{ text: 'Frame the reader, then hold still and ready' },
			{ text: 'Keep moving until it is live' },
			{ text: 'Do a slow zoom so it looks lively' },
			{ text: 'Wait for the lamp to go live, then find the reader' }
		],
		answer: 0,
		why: 'Next means "you are about to go live". Be framed before the cut and keep still, so the cut lands on a steady shot.'
	},
	{
		id: 'battery',
		tally: 'off',
		prompt: 'Your camera shows a low battery and it is not in use.',
		options: [
			{ text: 'Tell the director, then swap it now' },
			{ text: 'Wait until it runs out' },
			{ text: 'Swap it quickly without saying anything' },
			{ text: 'Swap it during the next song' }
		],
		answer: 0,
		why: 'Now is the safest time, and the director needs to know your camera will be away for a moment.'
	},
	{
		id: 'soft-focus',
		tally: 'live',
		prompt: 'Your shot is live and you notice the focus is a little soft.',
		options: [
			{ text: 'A small, slow focus fix' },
			{ text: 'Rack the focus right out and back in to find it' },
			{ text: 'Leave it; it is only a little soft' },
			{ text: 'Zoom in to check, then out again' }
		],
		answer: 0,
		why: 'Fix it, but gently. A slow touch of focus is hard to see; a big hunt in and out is the thing everyone notices.'
	}
];

export const onAirRound = (seed: number): PickQuestion[] =>
	choiceRound(ON_AIR_BANK, seed, ON_AIR_PER_ROUND);
