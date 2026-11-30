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
	| 'bulb';

export type PathStepState = 'done' | 'now' | 'next';

export const PREVIEW_NAMES = ['Sam', 'Pat', 'Jordan'] as const;

export const previewFixture = {
	/** Short name of each screen, for the dot buttons. */
	names: {
		path: 'Your path',
		lesson: 'A lesson',
		badges: 'Badges',
		thisSunday: 'This Sunday'
	},
	/** What each screen shows, in words, for people who cannot see it. */
	describe: {
		path: 'A phone screen titled Your path: Sound. Five steps down a trail: two are done, the third is marked Now, and two are marked Next.',
		lesson:
			'A phone screen with a short lesson on reading a level meter and one quiz question with three answers. The chosen answer is marked Correct.',
		badges:
			'A phone screen showing Level 3 with a progress bar and nine badges. Five are earned and four are marked Not yet.',
		thisSunday:
			'A phone screen titled This Sunday. It shows the job, Sound, arrive at 9:00, who is beside you, Pat, and a checklist of four items with two ticked.'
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
		time: 'Arrive 9:00',
		with: 'With Pat',
		checklistTitle: 'Your checklist',
		checklist: [
			{ text: 'Power on the desk', ticked: true },
			{ text: 'Check the stage mics', ticked: true },
			{ text: 'Set the starting levels', ticked: false },
			{ text: 'Sound check with the band', ticked: false }
		]
	}
};

export type PreviewFixture = typeof previewFixture;
