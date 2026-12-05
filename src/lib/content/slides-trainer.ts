// The slides trainer's words (DESIGN.md "Slides trainer", docs/REFERENCE.md "Slides trainer"): an ORIGINAL,
// simplified practice version of the slides computer, never a copy of the real app's screens,
// icons or wording. Facts about how the real app behaves were checked against the maker's public
// help pages (listed in the PR) and written in our own words. The service, songs and readings
// below are placeholder words written for this trainer: never a real hymn, song, Bible passage,
// order of worship or person's name.
// Until Nathan or the ProPresenter lead checks it against the booth computer,
// `slidesTrainerChecked` stays false and the page says "Being checked".

import { TRAINER_CHECKED } from '#lib/trainers.js';
/** Flip to true once the booth's set-up (keys, clear, logo) has been checked. */
export const slidesTrainerChecked: boolean = TRAINER_CHECKED.slides;

// ---------------------------------------------------------------------------------------------
// The practice service

export type ItemKind = 'welcome' | 'call' | 'song' | 'notices' | 'reading' | 'sermon' | 'closing';

export interface PracticeSlide {
	id: string;
	/** The group label under the slide, as in the real grid (Verse 1, Chorus...). */
	group: string;
	/** The words on the slide. */
	lines: readonly string[];
}

export interface PracticeItem {
	id: string;
	title: string;
	kind: ItemKind;
	/** Sung items move at singing pace, the rest at reading pace. */
	pace: 'sung' | 'read';
	slides: readonly PracticeSlide[];
}

export const SERVICE: readonly PracticeItem[] = [
	{
		id: 'welcome',
		title: 'Welcome',
		kind: 'welcome',
		pace: 'read',
		slides: [{ id: 'w1', group: 'Title', lines: ['Welcome', 'Practice service'] }]
	},
	{
		id: 'call',
		title: 'Call to worship',
		kind: 'call',
		pace: 'read',
		slides: [
			{
				id: 'c1',
				group: 'Part 1',
				lines: [
					'Leader: The doors are open and the lights are on.',
					'All: We have come to listen and to sing.'
				]
			},
			{
				id: 'c2',
				group: 'Part 2',
				lines: ['Leader: Bring whatever you carry today.', 'All: We bring it, and we are here.']
			}
		]
	},
	{
		id: 'song-door',
		title: 'Open Door (practice song)',
		kind: 'song',
		pace: 'sung',
		slides: [
			{
				id: 'd-v1',
				group: 'Verse 1',
				lines: ['We come in from the busy street', 'with all the week behind us']
			},
			{
				id: 'd-c',
				group: 'Chorus',
				lines: ['Open the door and let us in', 'there is room around the table']
			},
			{
				id: 'd-v2',
				group: 'Verse 2',
				lines: ['We bring the little and the much', 'and set it down together']
			},
			{
				id: 'd-c2',
				group: 'Chorus',
				lines: ['Open the door and let us in', 'there is room around the table']
			}
		]
	},
	{
		id: 'notices',
		title: 'Notices',
		kind: 'notices',
		pace: 'read',
		slides: [{ id: 'n1', group: 'Notices', lines: ['This week', 'Practice notice slide'] }]
	},
	{
		id: 'reading',
		title: 'Reading (practice words)',
		kind: 'reading',
		pace: 'read',
		slides: [
			{
				id: 'r1',
				group: 'Part 1',
				lines: [
					'A traveller stopped at a well at noon.',
					'She drew water for herself and for a stranger.'
				]
			},
			{
				id: 'r2',
				group: 'Part 2',
				lines: [
					'The stranger thanked her and went on his way.',
					'And the well was never empty after that.'
				]
			}
		]
	},
	{
		id: 'sermon',
		title: 'Sermon',
		kind: 'sermon',
		pace: 'read',
		slides: [
			{ id: 's1', group: 'Title', lines: ['Light for the Next Step', 'Practice sermon title'] }
		]
	},
	{
		id: 'song-river',
		title: 'Morning River (practice song)',
		kind: 'song',
		pace: 'sung',
		slides: [
			{
				id: 'm-v1',
				group: 'Verse 1',
				lines: ['The river runs beside the town', 'it never stops for resting']
			},
			{
				id: 'm-c',
				group: 'Chorus',
				lines: ['Carry us on, carry us on', 'to where the water is clear']
			},
			{
				id: 'm-v2',
				group: 'Verse 2',
				lines: ['The bridges hum as we cross over', 'the lanterns line the edges']
			}
		]
	},
	{
		id: 'closing',
		title: 'Closing',
		kind: 'closing',
		pace: 'read',
		slides: [{ id: 'x1', group: 'Title', lines: ['Go in peace', 'Practice closing slide'] }]
	}
];

// ---------------------------------------------------------------------------------------------
// Explore: the regions and actions of the practice screen

export type PartKey =
	'playlist' | 'grid' | 'group' | 'next-up' | 'live' | 'next' | 'previous' | 'clear' | 'logo';

export interface ExplorePart {
	key: PartKey;
	name: string;
	/** What it does, in one or two short sentences. */
	what: string;
	/** When you use it on a Sunday. */
	sunday: string;
	/** "Leave it alone unless...", only where that is honest. */
	careful?: string;
	/** The key on the real keyboard, where there is one. */
	keys?: string;
}

export const EXPLORE_PARTS: readonly ExplorePart[] = [
	{
		key: 'playlist',
		name: 'Playlist',
		what: "This Sunday's service, one item per row, in order: songs, readings, the sermon title.",
		sunday: 'Pick an item here to see its slides. Use it when the leader skips or moves an item.',
		careful:
			'Picking an item only shows its slides. Nothing reaches the screens until you pick a slide.'
	},
	{
		key: 'grid',
		name: 'Slides',
		what: 'Every slide of the item you picked, in order. A click puts that slide on the screens at once.',
		sunday:
			'Most of the morning you look here. Click a slide to jump straight to it, such as a chorus sung again.'
	},
	{
		key: 'group',
		name: 'Group label',
		what: 'The coloured bar under a slide names its part of the song, such as Verse 1 or Chorus.',
		sunday: 'Use it to find the chorus fast when the band goes back to it.'
	},
	{
		key: 'next-up',
		name: 'Next up',
		what: 'The slide that Next will send. The real app shows this in its own way; here it sits beside Live.',
		sunday: 'Glance at it before you press Next, so you know which words come up.'
	},
	{
		key: 'live',
		name: 'Live',
		what: 'What the room and the stream see right now.',
		sunday: 'Check it after every change, without turning round to look at the wall.'
	},
	{
		key: 'next',
		name: 'Next slide',
		what: 'Sends the slide after the one that is live.',
		sunday:
			'Press it on the last word of a slide, so the next words are up before anyone sings them.',
		keys: 'Right arrow'
	},
	{
		key: 'previous',
		name: 'Previous slide',
		what: 'Sends the slide before the one that is live.',
		sunday: 'If you went one too far, press it straight away. A quick fix is barely noticed.',
		keys: 'Left arrow'
	},
	{
		key: 'clear',
		name: 'Clear',
		what: 'Takes the words off the screens straight away, leaving the plain background.',
		sunday: 'Use it when the wrong slide goes up, or when an item ends and nothing should show.',
		careful: 'Leave it alone in the middle of a song unless the wrong words are up.',
		keys: 'F1 clears everything in the real app'
	},
	{
		key: 'logo',
		name: 'Logo',
		what: "Puts the church's resting picture on the screens instead of words.",
		sunday: 'Before the service, during the sermon if nothing else is shown, and as people leave.',
		careful: 'How the booth shows its logo or a blank screen is being checked.'
	}
];

// ---------------------------------------------------------------------------------------------
// Try it: the follow-along script. Each step is one line the leader says or sings, and what
// should be live while it is said. A change of screen is judged against the step where it starts.

/** What should be live: a slide, or a resting screen (the logo or a clear screen both count). */
export type Expect = { kind: 'slide'; item: string; slide: string } | { kind: 'rest' };

export interface ScriptStep {
	/** The words said or sung. Stage directions are in round brackets. */
	say: string;
	expect: Expect;
	pace: 'sung' | 'read';
	/** A recovery this step teaches, shown as a calm hint before it. */
	moment?: 'repeat' | 'skip' | 'rest' | 'end';
}

export interface FollowPart {
	id: 'opening' | 'middle' | 'end';
	title: string;
	what: string;
	/** The items, by id, in the order the leader takes them. */
	items: readonly string[];
	/** The playlist item and slide that are picked at the start. */
	start: { item: string; slide: string; live: 'slide' | 'logo' };
}

export const FOLLOW_PARTS: readonly FollowPart[] = [
	{
		id: 'opening',
		title: 'Opening',
		what: 'From the logo into the welcome, the call to worship and the first song.',
		items: ['welcome', 'call', 'song-door'],
		start: { item: 'welcome', slide: 'w1', live: 'logo' }
	},
	{
		id: 'middle',
		title: 'Middle',
		what: 'The leader skips the notices, then a reading and the sermon title.',
		items: ['notices', 'reading', 'sermon'],
		start: { item: 'notices', slide: 'n1', live: 'logo' }
	},
	{
		id: 'end',
		title: 'End',
		what: 'A song where the chorus comes round again, the closing, then the logo.',
		items: ['song-river', 'closing'],
		start: { item: 'song-river', slide: 'm-v1', live: 'logo' }
	}
];

/** Calm hints shown just before a recovery step. */
export const MOMENT_HINTS: Record<NonNullable<ScriptStep['moment']>, string> = {
	repeat: 'The band is going round the chorus again. Click the Chorus slide in the grid.',
	skip: 'The leader has skipped an item. Pick the reading in the playlist, then its first slide.',
	rest: 'Nothing needs words now. Put up the logo, or clear, as your booth does.',
	end: 'The service has ended. Leave the logo up as people go.'
};

// ---------------------------------------------------------------------------------------------
// Check yourself: questions for the "Screens on cue" drill. Each choice says what would happen
// on the screens, so a wrong pick teaches as much as a right one.

export type DrillAction =
	'next' | 'previous' | 'clear' | 'logo' | 'pick-chorus' | 'pick-reading' | 'pick-first' | 'wait';

export interface DrillChoice {
	action: DrillAction;
	label: string;
	/** What the room would see after this choice. */
	then: string;
}

export interface DrillQuestion {
	id: string;
	/** What is happening, in a line. */
	situation: string;
	/** What is live before the choice. */
	live: string;
	choices: readonly DrillChoice[];
	/** The right action. */
	answer: DrillAction;
	/** Why, in a line, shown once it is found. */
	why: string;
}

export const DRILL_QUESTIONS: readonly DrillQuestion[] = [
	{
		id: 'skip',
		situation: 'The leader says the notices are in the bulletin and goes straight to the reading.',
		live: 'The last chorus of Open Door',
		choices: [
			{
				action: 'next',
				label: 'Press Next',
				then: 'The notices slide goes up while the reader starts.'
			},
			{
				action: 'pick-reading',
				label: 'Pick Reading in the playlist, then its first slide',
				then: 'The first words of the reading go up as the reader starts.'
			},
			{
				action: 'clear',
				label: 'Clear',
				then: 'The screens go plain and the room has no words to follow.'
			},
			{ action: 'wait', label: 'Wait and see', then: 'The chorus stays up during the reading.' }
		],
		answer: 'pick-reading',
		why: 'When the leader skips an item, the playlist gets you there in two clicks.'
	},
	{
		id: 'repeat',
		situation: 'The last chorus has ended, but the band starts the chorus again.',
		live: 'The last chorus of Morning River',
		choices: [
			{
				action: 'next',
				label: 'Press Next',
				then: 'The closing slide goes up while everyone is still singing.'
			},
			{
				action: 'pick-chorus',
				label: 'Click the Chorus slide in the grid',
				then: 'The chorus words go up again, right on time.'
			},
			{ action: 'previous', label: 'Press Previous', then: 'Verse 2 goes up: the wrong words.' },
			{ action: 'logo', label: 'Logo', then: 'The logo goes up and the room loses the words.' }
		],
		answer: 'pick-chorus',
		why: 'A click on the slide jumps straight to it, wherever it sits in the song.'
	},
	{
		id: 'ended',
		situation: 'The closing words are said and people are starting to leave.',
		live: 'The closing slide',
		choices: [
			{
				action: 'next',
				label: 'Press Next',
				then: 'Nothing new: there is no slide after the closing.'
			},
			{ action: 'logo', label: 'Logo', then: 'The resting logo goes up as people leave.' },
			{ action: 'previous', label: 'Press Previous', then: 'An old slide comes back up.' },
			{
				action: 'pick-first',
				label: 'Pick the first item again',
				then: 'The welcome slide goes up as people leave.'
			}
		],
		answer: 'logo',
		why: 'At the end the screens rest on the logo. How your booth does this is being checked.'
	},
	{
		id: 'too-far',
		situation: 'You pressed Next twice by mistake. The band is still on Verse 1.',
		live: 'Verse 2, one too far',
		choices: [
			{
				action: 'previous',
				label: 'Press Previous',
				then: 'Back to the chorus. Press it again for Verse 1.'
			},
			{ action: 'next', label: 'Press Next', then: 'Even further ahead: the last chorus goes up.' },
			{ action: 'clear', label: 'Clear', then: 'The words vanish while everyone is singing.' },
			{
				action: 'wait',
				label: 'Wait for the band to catch up',
				then: 'The wrong words stay up for a whole verse.'
			}
		],
		answer: 'previous',
		why: 'A quick step back is barely noticed. Waiting leaves wrong words up.'
	},
	{
		id: 'wrong-item',
		situation: 'The sermon title went up in the middle of a song by mistake.',
		live: 'The sermon title',
		choices: [
			{
				action: 'clear',
				label: 'Clear, then click the right slide',
				then: 'The title vanishes and the right words follow.'
			},
			{
				action: 'next',
				label: 'Press Next',
				then: 'The next slide after the title goes up: still not the song.'
			},
			{ action: 'logo', label: 'Logo', then: 'The logo goes up and nobody has the words.' },
			{
				action: 'wait',
				label: 'Wait for the song to end',
				then: 'The title stays up for the whole song.'
			}
		],
		answer: 'clear',
		why: 'Clear first takes the wrong words down at once, then you find the right slide.'
	},
	{
		id: 'on-time',
		situation: 'The band is singing the last word of Verse 1.',
		live: 'Verse 1',
		choices: [
			{
				action: 'next',
				label: 'Press Next now',
				then: 'The chorus is up just before anyone sings it.'
			},
			{
				action: 'wait',
				label: 'Wait for the chorus to start',
				then: 'The room starts the chorus with no words.'
			},
			{ action: 'clear', label: 'Clear', then: 'The screens go plain right before the chorus.' },
			{ action: 'pick-first', label: 'Pick the first slide', then: 'Verse 1 goes up again.' }
		],
		answer: 'next',
		why: 'The last word of a slide is the moment: the next words are up before they are sung.'
	}
];
