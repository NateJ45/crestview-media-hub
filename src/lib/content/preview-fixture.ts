// Placeholder data for the "hub glimpse" on the public home page (hubPreview block). Static
// and invented: the only names are the placeholders Sam, Pat and Jordan. It imports nothing,
// least of all anything from the server or a store, and is never read from the hub's data.
// preview-fixture.spec.ts checks that no email, phone-like number or other name creeps in.

export type PreviewIcon =
	| 'mic'
	| 'music'
	| 'camera'
	| 'video'
	| 'book'
	| 'clock'
	| 'heart'
	| 'trophy'
	| 'medal'
	| 'check'
	| 'clipboard'
	| 'live'
	| 'team'
	| 'lock'
	| 'bulb'
	| 'slides'
	| 'video'
	| 'calendar';

export type PathStepState = 'done' | 'now' | 'next';

export const PREVIEW_NAMES = ['Sam', 'Pat', 'Jordan'] as const;

/** The invented dates count from the coming Sunday, so a demo never shows a "Sun" that is a
 * weekday or a date long past. `weeks` is how many Sundays after the coming one. */
export function demoSunday(weeks: number, now: Date = new Date()): string {
	const d = new Date(now);
	d.setDate(d.getDate() + ((7 - d.getDay()) % 7) + weeks * 7);
	const month = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ')[d.getMonth()];
	return `Sun ${d.getDate()} ${month}`;
}

export const previewFixture = {
	/** Short name of each screen, for the dot buttons. */
	names: {
		path: 'Your path',
		lesson: 'A lesson',
		badges: 'Badges',
		thisSunday: 'This Sunday',
		sundays: 'Your Sundays',
		cover: "Can't make it",
		live: 'Live Sunday',
		help: "Something's wrong?",
		practice: 'Practice',
		welcome: 'Your first Sunday'
	},
	/** The icon beside each screen's name in the explorer list. */
	icons: {
		path: 'route',
		lesson: 'book',
		badges: 'medal',
		thisSunday: 'clipboard',
		sundays: 'calendar',
		cover: 'user-check',
		live: 'live',
		help: 'help',
		practice: 'target',
		welcome: 'heart'
	} as const,
	/** What each screen shows, in words, for people who cannot see it. */
	describe: {
		path: 'A phone screen titled Your path: Sound. Five steps down a trail: two are done, the third is marked Now, and two are marked Next.',
		lesson:
			'A phone screen with a short lesson on reading a level meter and one quiz question with three answers. The chosen answer is marked Correct.',
		badges:
			'A phone screen showing Level 3 with a progress bar and nine badges. Five are earned and four are marked Not yet.',
		thisSunday:
			'A phone screen titled This Sunday. It shows the job, Sound, arrive at 8:15, who is beside you, Pat, and a checklist of four items with two ticked.',
		sundays:
			"A phone screen titled Your Sundays. Four dates with a job each. The first says You'll be there, the next three have an I'll be there button and the words Not yet, then Add them to your calendar.",
		cover:
			"A phone screen titled Can't make it, for a Sunday coming up. Under Who could cover are Pat, Jordan and Sam, all Trained. Then What happens next: the leaders hear straight away, one of them asks, and they say yes in the app.",
		live: 'A phone screen showing a Live lamp and the order of service, following Pat. Four items are done, the sermon is marked Now, and the next hymn and the blessing are marked Next.',
		help: 'A phone screen with a quick card for No sound from the stage mics: four numbered checks to try, then who to grab if it is still stuck, the sound lead.',
		practice:
			"A phone screen with practice drill 3 of 5. A drawn row of six faders with the third picked out, the question The pastor is too quiet, which fader, and the answer That's the one, with why.",
		welcome:
			"A phone screen titled Your first Sunday: arrive half an hour early, Pat meets you at the booth, you sit beside Pat on Sound, bring nothing but yourself, and an I'll be there button."
	},
	path: {
		title: 'Your path: Sound',
		sub: '2 of 5 steps done',
		job: 'Sound',
		steps: [
			{ title: 'Meet the desk', state: 'done' as PathStepState },
			{ title: 'Mixer basics', state: 'done' as PathStepState },
			{ title: 'Run a sound check', state: 'now' as PathStepState },
			{ title: 'Shadow Pat for a Sunday', state: 'next' as PathStepState },
			{ title: 'Run it with the checklist', state: 'next' as PathStepState }
		],
		stateWords: { done: 'Done', now: 'Now', next: 'Next' }
	},
	lesson: {
		eyebrow: 'Lesson 3 of 5',
		progress: 60,
		title: 'Reading a level meter',
		lines: [
			'The meter shows how loud the signal is. Most of the time it should sit in the middle.',
			'Short peaks near the top are fine. Staying there is not.'
		],
		question: 'A song is loud. Where should the meter mostly sit?',
		answers: [
			{ text: 'Pinned at the top', chosen: false },
			{ text: 'Mostly in the middle', chosen: true },
			{ text: 'Barely moving', chosen: false }
		],
		correct: 'Correct'
	},
	badges: {
		level: 'Level 3',
		levelSub: 'Almost at Level 4',
		progress: 70,
		items: [
			{ name: 'First lesson', icon: 'book' as PreviewIcon, hue: 'cyan', earned: true },
			{ name: 'Sound check', icon: 'mic' as PreviewIcon, hue: 'blue', earned: true },
			{ name: 'On time', icon: 'clock' as PreviewIcon, hue: 'purple', earned: true },
			{ name: 'First shadow', icon: 'team' as PreviewIcon, hue: 'pink', earned: true },
			{ name: 'Quiz streak', icon: 'bulb' as PreviewIcon, hue: 'indigo', earned: true },
			{ name: 'Ran a Sunday', icon: 'live' as PreviewIcon, hue: 'cyan', earned: false },
			{ name: 'Backup plan', icon: 'clipboard' as PreviewIcon, hue: 'blue', earned: false },
			{ name: 'Teach a friend', icon: 'heart' as PreviewIcon, hue: 'pink', earned: false },
			{ name: 'Full path', icon: 'trophy' as PreviewIcon, hue: 'purple', earned: false }
		],
		notYet: 'Not yet'
	},
	thisSunday: {
		title: 'This Sunday',
		job: 'Sound',
		jobIcon: 'mic' as PreviewIcon,
		time: 'Arrive 8:15',
		with: 'With Pat',
		checklistTitle: 'Your checklist',
		checklist: [
			{ text: 'Power on the desk', ticked: true },
			{ text: 'Check the stage mics', ticked: true },
			{ text: 'Set the starting levels', ticked: false },
			{ text: 'Sound check with the band', ticked: false }
		]
	},
	sundays: {
		title: 'Your Sundays',
		sub: 'Next 4 on the schedule',
		items: [
			{ weeks: 0, service: '9:00', job: 'Sound', icon: 'mic' as PreviewIcon, yes: true },
			{
				weeks: 2,
				service: '11:00',
				job: 'Slides',
				icon: 'slides' as PreviewIcon,
				yes: false
			},
			{ weeks: 4, service: '9:00', job: 'Sound', icon: 'mic' as PreviewIcon, yes: false },
			{
				weeks: 6,
				service: '11:00',
				job: 'Stream',
				icon: 'video' as PreviewIcon,
				yes: false
			}
		],
		calendar: 'Add them to your calendar',
		yesWord: "You'll be there",
		notYet: 'Not yet',
		button: "I'll be there",
		cant: "I can't make it"
	},
	cover: {
		title: "Can't make it",
		weeks: 1,
		job: 'Sound',
		heading: 'Who could cover',
		people: [
			{ name: 'Pat', state: 'Trained' },
			{ name: 'Jordan', state: 'Trained' },
			{ name: 'Sam', state: 'Trained' }
		],
		nextHeading: 'What happens next',
		next: [
			'The leaders hear straight away',
			'One of them asks who could cover',
			'They say yes in the app'
		],
		foot: 'You never have to ring round.'
	},
	live: {
		lamp: 'Live',
		title: 'Sunday service',
		following: 'Following Pat',
		items: [
			{ title: 'Welcome', state: 'done' as PathStepState },
			{ title: 'Hymn 1', state: 'done' as PathStepState },
			{ title: 'Prayer', state: 'done' as PathStepState },
			{ title: 'Reading', state: 'done' as PathStepState },
			{ title: 'Sermon', state: 'now' as PathStepState },
			{ title: 'Hymn 2', state: 'next' as PathStepState },
			{ title: 'Blessing', state: 'next' as PathStepState }
		],
		stateWords: { done: 'Done', now: 'Now', next: 'Next' }
	},
	help: {
		eyebrow: 'Quick card',
		title: 'No sound from the stage mics',
		steps: [
			'Is the mic switched on?',
			'Is its channel unmuted?',
			'Is the master fader up?',
			'Is the cable in at the stage box?'
		],
		grabLabel: 'Still stuck? Grab',
		grab: 'The sound lead'
	},
	welcome: {
		eyebrow: 'Welcome',
		title: 'Your first Sunday',
		weeks: 0,
		rows: [
			{ icon: 'clock' as PreviewIcon, text: 'Arrive half an hour early' },
			{ icon: 'team' as PreviewIcon, text: 'Pat meets you at the booth' },
			{ icon: 'mic' as PreviewIcon, text: 'You sit beside Pat on Sound' },
			{ icon: 'heart' as PreviewIcon, text: 'Bring nothing but yourself' }
		],
		button: "I'll be there",
		foot: 'Questions? Ask in the app before Sunday.'
	},
	/** The This Sunday checklist each job sees, for the phone on its job card. */
	jobs: {
		sound: {
			arrive: 'Arrive 8:15',
			checklist: [
				'Power on the desk',
				'Check the stage mics',
				'Sound check with the band',
				'Mics down after the blessing'
			]
		},
		pp: {
			arrive: 'Arrive 8:30',
			checklist: [
				"Open this week's slides",
				'Check the hymn words',
				'Run through with the order',
				'Next slide ready, always'
			]
		},
		stream: {
			arrive: 'Ready from 10:45',
			checklist: [
				'Start the stream early',
				'Check picture and sound',
				'Follow the order of service',
				'End the stream after the blessing'
			]
		},
		cam: {
			arrive: 'Ready from 10:45',
			checklist: [
				'Set up the camera shots',
				'Check the pulpit is in focus',
				'Follow the order of service',
				'Hold each shot steady'
			]
		},
		photo: {
			arrive: 'Arrive 8:40',
			checklist: [
				'Charge and check the camera',
				'Read the shot list',
				'Shoot the welcome and the music',
				'Upload your best ones after'
			]
		},
		video: {
			arrive: 'Arrive 8:40',
			checklist: [
				'Charge and check the camera',
				'Read the shot list',
				'Film short, steady clips',
				'Upload your clips after'
			]
		}
	} as Record<string, { arrive: string; checklist: string[] }>,
	/** How many of a job card's checklist items show ticked. */
	jobTicked: 2,
	practice: {
		eyebrow: 'Find the control',
		round: 'Drill 3 of 5',
		question: 'The pastor is too quiet. Which fader?',
		faders: [62, 48, 30, 70, 55, 40],
		picked: 2,
		labels: ['1', '2', '3', '4', '5', '6'],
		answer: "That's the one",
		why: 'Each strip is one mic, and the pulpit mic is on 3. Push it up a little at a time.'
	}
};

export type PreviewFixture = typeof previewFixture;
