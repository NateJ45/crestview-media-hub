// The stream trainer (docs/REFERENCE.md "Stream trainer", DESIGN.md "Stream trainer"): words for the two
// practice screens, the pre-flight, the faults, the placeholder service and the check questions.
// A closed simulation: our own simplified drawing of the regions a volunteer meets, never a copy
// of OBS, ProPresenter or Subsplash, and nothing here reaches the real stream. Facts are general
// ones from the makers' public help pages, in our own words. No real scene names, stream keys,
// addresses, logins or checklist text: Nathan or the stream lead checks it against the booth, and
// until then `streamTrainerChecked` stays false and the page says "Being checked".

import { TRAINER_CHECKED } from '#lib/trainers.js';
/** Flip to true once Nathan or the stream lead has checked the trainer against the booth. */
export const streamTrainerChecked: boolean = TRAINER_CHECKED.stream;

export type SetupId = 'trad' | 'contemp';

export interface Setup {
	id: SetupId;
	/** The switch label. */
	label: string;
	/** The service, in plain words. */
	service: string;
	/** The computer that sends the stream. */
	sender: string;
	/** Where the picture goes next. */
	next: string;
}

export const SETUPS: readonly Setup[] = [
	{
		id: 'trad',
		label: 'Traditional, 11:00 (OBS)',
		service: 'The Traditional service at 11:00 in the Main Sanctuary.',
		sender: 'The stream computer runs OBS. A camera operator chooses the shots.',
		next: 'then out through Subsplash'
	},
	{
		id: 'contemp',
		label: 'Contemporary (ProPresenter)',
		service: 'The Contemporary service.',
		sender: 'The slides computer runs ProPresenter, which sends the stream itself.',
		next: 'then out through Subsplash'
	}
];

export const isSetupId = (v: unknown): v is SetupId => v === 'trad' || v === 'contemp';

/** A part of the practice screen, lit one at a time in Explore. */
export interface Region {
	key: string;
	name: string;
	what: string;
	sunday: string;
	/** "Leave it alone unless...", only where that is honest. */
	leave?: string;
}

export const REGIONS: Record<SetupId, readonly Region[]> = {
	trad: [
		{
			key: 'scenes',
			name: 'Scenes',
			what: 'A list of ready-made pictures: a camera shot, the slides, or a holding card.',
			sunday: 'Pick the one that fits what is happening. The camera operator may ask for one.',
			leave: 'Leave the names and order alone: other people rely on them being the same each week.'
		},
		{
			key: 'preview',
			name: 'Preview',
			what: 'The picture lined up next. Nobody at home can see it yet.',
			sunday: 'Check a scene here before you send it out.'
		},
		{
			key: 'program',
			name: 'Program',
			what: 'The picture going out right now. This is what people at home see.',
			sunday: 'Glance at it often. It should match the service.'
		},
		{
			key: 'transition',
			name: 'Transition',
			what: 'Swaps the preview into program, with a short fade.',
			sunday: 'Press it on the breath between items, never in the middle of a sentence.'
		},
		{
			key: 'meter',
			name: 'Audio meter',
			what: 'How loud the sound from the sound desk is on its way into the stream.',
			sunday:
				'It should move with the voices, reaching the upper part of the bar when it is loud, never stuck at the top.',
			leave:
				'Leave the stream volume alone unless the sound desk asks. Tell them when it looks wrong.'
		},
		{
			key: 'start',
			name: 'Start streaming',
			what: 'Starts sending the picture and sound out to Subsplash.',
			sunday: 'Press it once, on purpose, after the pre-flight checks.',
			leave: 'Never stop it during the service to fix something. Viewers would lose the stream.'
		},
		{
			key: 'status',
			name: 'Status line',
			what: 'Says whether the computer is sending, and for how long.',
			sunday: 'A steady "sending" line means the computer is doing its part.'
		},
		{
			key: 'far-end',
			name: 'At home',
			what: 'What a viewer sees on Subsplash, a little later than the room.',
			sunday: 'Check it on a phone or second screen after you start. The button alone is not proof.'
		}
	],
	contemp: [
		{
			key: 'output',
			name: 'Stream output',
			what: 'The picture ProPresenter sends to the stream: the slides and any video behind them.',
			sunday: 'Check it shows what the room screens show, or the holding card before the start.'
		},
		{
			key: 'clear',
			name: 'Clear slides',
			what: 'Takes the words off. The stream then shows what is behind them.',
			sunday: 'Clearing the words is fine. The stream keeps going with the background.',
			leave:
				'Leave the background alone unless the planner asks: it is what the stream falls back to.'
		},
		{
			key: 'meter',
			name: 'Audio meter',
			what: 'How loud the sound from the sound desk is on its way into the stream.',
			sunday:
				'It should move with the voices, reaching the upper part of the bar when it is loud, never stuck at the top.',
			leave:
				'Leave the stream volume alone unless the sound desk asks. Tell them when it looks wrong.'
		},
		{
			key: 'start',
			name: 'Start stream',
			what: 'Starts sending the stream output and sound out to Subsplash.',
			sunday: 'Press it once, on purpose, after the pre-flight checks.',
			leave: 'Never stop it during the service to fix something. Viewers would lose the stream.'
		},
		{
			key: 'status',
			name: 'Status line',
			what: 'Says whether ProPresenter is sending, and for how long.',
			sunday: 'A steady "sending" line means the computer is doing its part.'
		},
		{
			key: 'far-end',
			name: 'At home',
			what: 'What a viewer sees on Subsplash, a little later than the room.',
			sunday: 'Check it on a phone or second screen after you start. The button alone is not proof.'
		}
	]
};

/** The camera pictures in the Traditional practice screen. Our own drawings, placeholder names. */
export type SceneId = 'holding' | 'wide' | 'pulpit' | 'choir' | 'font' | 'slides';

export interface Scene {
	id: SceneId;
	name: string;
	/** What the drawing shows, for someone who cannot see it. */
	alt: string;
}

export const SCENES: readonly Scene[] = [
	{ id: 'holding', name: 'Holding card', alt: 'A plain card that says the service starts soon.' },
	{ id: 'wide', name: 'Wide', alt: 'The whole front of the church: pulpit, table and choir.' },
	{ id: 'pulpit', name: 'Pulpit', alt: 'A closer shot of the pulpit and the person speaking.' },
	{ id: 'choir', name: 'Choir', alt: 'The choir in rows, singing.' },
	{ id: 'font', name: 'Font', alt: 'The font, the bowl used for baptism, close up.' },
	{ id: 'slides', name: 'Slides', alt: 'The words on screen, full frame.' }
];

export const sceneById = (id: string): Scene | undefined => SCENES.find((s) => s.id === id);

// ---------- going live ----------

export interface Step {
	key: string;
	/** The button or check, short. */
	label: string;
	/** Why it sits at this point in the order. */
	why: string;
}

/** The pre-flight in a sensible order: picture, sound, the right scene or output, start, far end. */
export const PREFLIGHT: Record<SetupId, readonly Step[]> = {
	trad: [
		{
			key: 'picture',
			label: 'Check the picture',
			why: 'Every camera scene shows a clear, level picture.'
		},
		{
			key: 'sound',
			label: 'Check the sound on the meter',
			why: 'Ask the sound desk to talk or play something and watch the meter move.'
		},
		{
			key: 'scene',
			label: 'Put the holding card in program',
			why: 'People who join early see a calm card, not an empty church.'
		},
		{
			key: 'start',
			label: 'Start streaming',
			why: 'Only now, once the picture, sound and opening card are ready.'
		},
		{
			key: 'far-end',
			label: 'Check it at home',
			why: 'Watch the stream arrive on Subsplash. Then you know it is really out.'
		}
	],
	contemp: [
		{
			key: 'output',
			label: 'Check the stream output',
			why: 'The stream output shows a clear picture, with the right look behind the words.'
		},
		{
			key: 'sound',
			label: 'Check the sound on the meter',
			why: 'Ask the sound desk to talk or play something and watch the meter move.'
		},
		{
			key: 'holding',
			label: 'Show the holding slide',
			why: 'People who join early see a calm card until the service starts.'
		},
		{
			key: 'start',
			label: 'Start the stream',
			why: 'Only now, once the picture, sound and opening slide are ready.'
		},
		{
			key: 'far-end',
			label: 'Check it at home',
			why: 'Watch the stream arrive on Subsplash. Then you know it is really out.'
		}
	]
};

/** Finishing cleanly, the same in both set-ups. */
export const FINISH: readonly Step[] = [
	{
		key: 'end-card',
		label: 'Show the closing card',
		why: 'After the last words, give people at home a calm ending.'
	},
	{
		key: 'stop',
		label: 'Stop the stream',
		why: 'Once the closing card has been up for a little while.'
	},
	{
		key: 'far-end-ended',
		label: 'Check it ended at home',
		why: 'The stream on Subsplash ends too. Then nobody is left watching an empty room.'
	}
];

// ---------- watching it ----------

export type ResponseId = 'tell-sound' | 'check-source' | 'switch-scene' | 'all-well' | 'restart';

export const RESPONSES: readonly { id: ResponseId; label: string }[] = [
	{ id: 'tell-sound', label: 'Tell the sound desk' },
	{ id: 'check-source', label: 'Check the cable or source' },
	{ id: 'switch-scene', label: 'Switch to the right picture' },
	{ id: 'all-well', label: 'All is well: keep watching' },
	{ id: 'restart', label: 'Stop and restart the stream' }
];

/** What the meter shows, drawn on the practice screen. */
export type MeterState = 'good' | 'quiet' | 'clipping' | 'silent';
/** What the picture shows. */
export type PictureState = 'good' | 'frozen' | 'wrong' | 'black';

export interface Fault {
	id: string;
	setups: readonly SetupId[];
	/** What you notice, in one line. */
	notice: string;
	meter: MeterState;
	picture: PictureState;
	answer: ResponseId;
	/** The calm explanation, shown after any pick. */
	why: string;
	/** What would happen after each wrong pick, where it is worth saying. */
	ifNot?: Partial<Record<ResponseId, string>>;
}

const RESTART =
	'Stopping the stream cuts off everyone at home, and it can end the live event so some never find their way back.';

export const FAULTS: readonly Fault[] = [
	{
		id: 'quiet',
		setups: ['trad', 'contemp'],
		notice: 'The meter barely moves while the preacher is speaking.',
		meter: 'quiet',
		picture: 'good',
		answer: 'tell-sound',
		why: 'Too quiet at home. The level is set at the sound desk, so a quiet word to them is the fix.',
		ifNot: {
			'check-source': 'The sound is there, only small. Nothing is unplugged.',
			restart: RESTART
		}
	},
	{
		id: 'clipping',
		setups: ['trad', 'contemp'],
		notice: 'The meter jumps into the top of the bar on every loud chord.',
		meter: 'clipping',
		picture: 'good',
		answer: 'tell-sound',
		why: 'Too loud at home: it will crackle. The sound desk can bring the stream level down.',
		ifNot: { restart: RESTART }
	},
	{
		id: 'silent',
		setups: ['trad', 'contemp'],
		notice: 'The room is singing, but the meter is completely flat.',
		meter: 'silent',
		picture: 'good',
		answer: 'check-source',
		why: 'No sound is reaching the computer at all. Check the sound input is not muted and the cable is in, then tell the sound desk.',
		ifNot: {
			'tell-sound': 'Worth doing next. First check this computer is not muted, which is quick.',
			restart: RESTART
		}
	},
	{
		id: 'frozen',
		setups: ['trad'],
		notice: 'The pulpit camera picture has stopped moving. The preacher is frozen mid-word.',
		meter: 'good',
		picture: 'frozen',
		answer: 'check-source',
		why: 'The camera picture has stuck. Switch to another scene so home has a moving picture, then check the camera and its cable.',
		ifNot: {
			'switch-scene':
				'A good first move. Then check the camera and its cable, or it will happen again.',
			restart: RESTART
		}
	},
	{
		id: 'wrong-scene',
		setups: ['trad'],
		notice: 'The sermon has started, but the stream still shows the choir.',
		meter: 'good',
		picture: 'wrong',
		answer: 'switch-scene',
		why: 'The picture is fine, just the wrong one. Line up the pulpit and change on the next breath.',
		ifNot: { restart: RESTART }
	},
	{
		id: 'black-output',
		setups: ['contemp'],
		notice: 'The words were cleared and the stream output went fully black.',
		meter: 'good',
		picture: 'black',
		answer: 'check-source',
		why: 'With no background behind the words, cleared means black. Put the background or holding look back.',
		ifNot: {
			'switch-scene': 'Close: the fix is the background behind the slides, not a different slide.',
			restart: RESTART
		}
	},
	{
		id: 'fine',
		setups: ['trad', 'contemp'],
		notice: 'The picture moves, the meter dances in the middle of the bar.',
		meter: 'good',
		picture: 'good',
		answer: 'all-well',
		why: 'Everything is right. Keep watching: a calm stream is the goal.',
		ifNot: { restart: RESTART }
	}
];

// ---------- camera shots (Traditional only) ----------

export interface Moment {
	id: string;
	/** What is happening, in a line. */
	what: string;
	/** The scene that fits. */
	fit: SceneId;
	/** Other scenes that also work, calmly allowed. */
	alsoFine?: readonly SceneId[];
	/** Why that shot. */
	why: string;
}

/** A placeholder service, in order. No real names or order of worship. */
export const MOMENTS: readonly Moment[] = [
	{
		id: 'before',
		what: 'Ten minutes before the start. People are finding their seats.',
		fit: 'holding',
		why: 'A calm card while people gather. The empty front is not much to watch.'
	},
	{
		id: 'welcome',
		what: 'The minister stands at the front and welcomes everyone.',
		fit: 'wide',
		alsoFine: ['pulpit'],
		why: 'A wide shot shows home the whole church as the service begins.'
	},
	{
		id: 'hymn',
		what: 'Everyone stands for the first hymn.',
		fit: 'slides',
		alsoFine: ['choir', 'wide'],
		why: 'People at home sing along with the words on screen.'
	},
	{
		id: 'reading',
		what: 'A reader comes to the lectern for the reading.',
		fit: 'pulpit',
		why: 'Close enough to see who is reading. Change once they reach the lectern, not while they walk.'
	},
	{
		id: 'anthem',
		what: 'The choir sings an anthem.',
		fit: 'choir',
		alsoFine: ['wide'],
		why: 'Show the people making the music.'
	},
	{
		id: 'sermon',
		what: 'The preacher begins the sermon.',
		fit: 'pulpit',
		why: 'A steady shot of the preacher. Then leave it: fewer changes, calmer stream.'
	},
	{
		id: 'baptism',
		what: 'The minister walks to the font for a baptism.',
		fit: 'font',
		alsoFine: ['wide'],
		why: 'The font is where it happens. Wide is fine while the family gathers.'
	},
	{
		id: 'blessing',
		what: 'The blessing at the end of the service.',
		fit: 'wide',
		why: 'Wide again, to close the service as it opened.'
	}
];

/** The advice the hub gives the Camera job, in four short lines. */
export const SHOT_ADVICE: readonly string[] = [
	'Slow and steady: small moves, never a hurried swing.',
	'Change on the breath between items, never in the middle of a sentence.',
	'Line the next shot up in preview first, then send it.',
	'When in doubt, wide is always safe.'
];

// ---------- check yourself ----------

export interface ChoiceQuestion {
	kind: 'choice';
	id: string;
	setups: readonly SetupId[];
	prompt: string;
	options: readonly string[];
	/** Index into options. */
	answer: number;
	why: string;
}

/** Single-answer questions. The answer is always the quickest, most likely check. */
export const CHECK_QUESTIONS: readonly ChoiceQuestion[] = [
	{
		kind: 'choice',
		id: 'no-sound-home',
		setups: ['trad', 'contemp'],
		prompt: 'People at home say there is no sound. What do you check first?',
		options: [
			'The audio meter on the streaming computer',
			'Restart the stream',
			'The camera cable',
			'The slides'
		],
		answer: 0,
		why: 'The meter tells you in a second whether sound reaches the computer at all.'
	},
	{
		kind: 'choice',
		id: 'is-it-out',
		setups: ['trad', 'contemp'],
		prompt: 'You pressed start. How do you know the stream is really out?',
		options: [
			'Watch it arrive on Subsplash on a phone',
			'The button changed colour',
			'Nobody has complained yet',
			'Press start again to be sure'
		],
		answer: 0,
		why: 'The far end is the proof. The button only says the computer is trying.'
	},
	{
		kind: 'choice',
		id: 'delay',
		setups: ['trad', 'contemp'],
		prompt: 'The stream at home is several seconds behind the room. What do you do?',
		options: [
			'Nothing: a delay is normal',
			'Restart the stream',
			'Tell the sound desk',
			'Switch to another scene'
		],
		answer: 0,
		why: 'Streams always run a little behind. Only a picture that never arrives needs help.'
	},
	{
		kind: 'choice',
		id: 'cleared',
		setups: ['contemp'],
		prompt: 'The slides are cleared during a prayer. What does the stream show?',
		options: [
			'The background behind the words',
			'Nothing: the stream stops',
			'The last slide, frozen',
			'The holding slide, by itself'
		],
		answer: 0,
		why: 'Clearing takes the words off. The stream keeps going with what is behind them.'
	},
	{
		kind: 'choice',
		id: 'drops',
		setups: ['trad', 'contemp'],
		prompt: 'The status line says the stream has dropped. What first?',
		options: [
			'Tell the stream lead, and follow the panic card',
			'Unplug the computer',
			'Wait until the end of the service',
			'Change the stream settings'
		],
		answer: 0,
		why: 'A drop is the one time to act fast, with help. The panic card has the steps.'
	}
];

export interface OrderQuestion {
	kind: 'order';
	id: string;
	setups: readonly SetupId[];
	prompt: string;
	/** In the right order. */
	steps: readonly string[];
	why: string;
}

export const ORDER_QUESTIONS: readonly OrderQuestion[] = [
	{
		kind: 'order',
		id: 'pre-flight-trad',
		setups: ['trad'],
		prompt: 'The Traditional service is about to start. Put these in order.',
		steps: PREFLIGHT.trad.map((s) => s.label),
		why: 'Picture, sound, the opening card, then start, then check it at home.'
	},
	{
		kind: 'order',
		id: 'pre-flight-contemp',
		setups: ['contemp'],
		prompt: 'The Contemporary service is about to start. Put these in order.',
		steps: PREFLIGHT.contemp.map((s) => s.label),
		why: 'Picture, sound, the opening slide, then start, then check it at home.'
	},
	{
		kind: 'order',
		id: 'finish',
		setups: ['trad', 'contemp'],
		prompt: 'The service has ended. Put these in order.',
		steps: FINISH.map((s) => s.label),
		why: 'A calm ending, then stop, then check it really ended.'
	}
];

/** The far end: how long a stream takes to show at home. Approximate, checked at the booth. */
export const FAR_END = {
	/** Shown in words. */
	realWords: 'On a Sunday it can take up to about a minute to show at home.',
	/** The practice wait, kept short so nobody sits through the real thing. */
	practiceMinMs: 4000,
	practiceMaxMs: 9000
} as const;
