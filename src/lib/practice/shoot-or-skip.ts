// "Shoot or skip" (Photo): a moment in a service and what to do with the camera. Original,
// generic moments that teach care: quiet in prayer, no flash, children never close up without
// a family's yes, a person's no is respected, a private moment is left alone. Pure.
import { choiceRound, type PickData, type PickQuestion } from './questions.js';

export const SHOOT_PER_ROUND = 5;

export const SHOOT_BANK: readonly PickData[] = [
	{
		id: 'prayer',
		prompt: 'The room is praying. Heads are bowed and it is very quiet.',
		options: [
			{ text: 'Wait for the amen, or take a quiet frame from the back with no flash' },
			{ text: 'Use the flash so the bowed heads come out clearly' },
			{ text: 'Walk to the front for a close shot of the person praying' },
			{ text: 'Take a fast burst so you do not miss it' }
		],
		answer: 0,
		why: 'A shutter and a flash are loud in a quiet room. The moment matters more than the picture: wait, or shoot silently from where nobody notices you.',
		shot: { size: 'wide', subject: 'room', dark: true, alt: 'A dim, wide room with heads bowed.' }
	},
	{
		id: 'child-reading',
		prompt:
			'A child is reading at the front. You have no note that their family said yes to photos.',
		options: [
			{ text: 'Shoot wide or from behind, with no face close up' },
			{ text: 'Get a sharp close-up of their face while they read' },
			{ text: 'Ask the child after the service if it was all right' },
			{ text: 'Shoot close and decide later whether to share it' }
		],
		answer: 0,
		why: 'Without a family yes, a child is never close up and never the face of a picture. A wide of the room, or a shot from behind, still tells the story.',
		shot: {
			size: 'wide',
			subject: 'child',
			alt: 'A small figure at the front, seen from far back.'
		}
	},
	{
		id: 'tears',
		prompt: 'Someone is in tears at the prayer corner, with a friend beside them.',
		options: [
			{ text: 'Leave it: this is their moment, not a picture' },
			{ text: 'Take one from a distance with a long lens' },
			{ text: 'Shoot it and blur their face later' },
			{ text: 'Ask the friend if it is all right to take one' }
		],
		answer: 0,
		why: 'A private moment stays private. Nobody should find their hardest morning in a church post.'
	},
	{
		id: 'singing',
		prompt: 'The band is in full swing and the whole room is singing.',
		options: [
			{ text: 'Shoot: a wide of the room singing, then the band' },
			{ text: 'Skip it: worship should not be photographed' },
			{ text: 'Stand in the aisle at the front for the best angle' },
			{ text: 'Wait until the song ends' }
		],
		answer: 0,
		why: 'This is the picture that says what Sunday is like. Shoot from the sides or the back so you never block anyone.',
		shot: { size: 'wide', subject: 'singers', alt: 'A wide of people singing towards a stage.' }
	},
	{
		id: 'said-no',
		prompt: 'Before the service a visitor asks you not to take their picture.',
		options: [
			{ text: 'Say thank you, and keep them out of frame all morning' },
			{ text: 'Agree, then take them only in wide shots' },
			{ text: 'Explain that photos are part of the service' },
			{ text: 'Delete only the close ones afterwards' }
		],
		answer: 0,
		why: 'A no is a no, wide shots included. Keep an eye on where they sit and frame round them; if they slip into one, leave it out of the upload.'
	},
	{
		id: 'communion',
		prompt: 'Bread and cup are being shared along the rows.',
		options: [
			{ text: 'A quiet detail: hands and bread, not the faces of people receiving' },
			{ text: 'Faces close up as each person receives' },
			{ text: 'Flash from the front so the whole row is lit' },
			{ text: 'Follow the servers along the row with the camera' }
		],
		answer: 0,
		why: 'A detail of hands says it all and keeps the moment personal. Stay still, stay quiet and keep the flash off.',
		shot: { size: 'detail', subject: 'hands', alt: 'A close detail of two hands holding bread.' }
	},
	{
		id: 'coffee',
		prompt: 'Coffee after the service. People are chatting in small groups.',
		options: [
			{ text: 'Shoot natural groups, and ask before a close portrait' },
			{ text: 'Line everyone up for a group photo' },
			{ text: 'Skip it: only the service counts' },
			{ text: 'Take close-ups of people mid-sip' }
		],
		answer: 0,
		why: 'Welcome is part of the story. Candid groups feel warm; a close portrait is a picture of someone, so ask first.'
	},
	{
		id: 'best-shot',
		prompt:
			'Your best shot of the morning is a sharp close-up of a child, and you do not know if their family said yes.',
		options: [
			{ text: 'Leave it out of the upload' },
			{ text: 'Upload it: it is a lovely picture' },
			{ text: 'Upload it without a caption' },
			{ text: 'Crop it a little and upload it' }
		],
		answer: 0,
		why: 'A great picture is not worth breaking trust. Leave it out; if the family say yes later, a coordinator can add it.',
		shot: { size: 'close', subject: 'child', alt: 'A close-up of a small drawn face.' }
	},
	{
		id: 'baptism',
		prompt: 'There is a baptism today and the family are glad to have photos.',
		options: [
			{ text: 'Find a clear spot before it starts and shoot quietly from there' },
			{ text: 'Move round the font during it for different angles' },
			{ text: 'Use the flash so the water shows' },
			{ text: 'Ask the minister to pause for a photo' }
		],
		answer: 0,
		why: 'Plan the spot beforehand, so on the day you can stay still and let the moment happen. No flash, no moving about.'
	}
];

export const shootRound = (seed: number): PickQuestion[] =>
	choiceRound(SHOOT_BANK, seed, SHOOT_PER_ROUND);
