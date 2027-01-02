// The email settings a person can change (docs/EMAIL-PLAN.md "Settings per person"). Pure: used by
// /my/settings, the "stop these emails" page and the senders. A new kind of email joins one of these
// or adds a row here. Sign-in and cover asks are never in this list: they cannot be turned off.

export type EmailChoice = 'instant' | 'weekly' | 'off';

export const EMAIL_SETTINGS = {
	sunday: {
		label: 'Your Sunday',
		hint: 'The Friday reminder when you are on.',
		stop: 'the Friday reminder',
		choices: ['instant', 'off'],
		fallback: 'instant'
	},
	rota: {
		label: 'Schedule changes',
		hint: 'When your own job moves, when a day you could not make is covered, and a question when someone who cannot make it suggests you.',
		stop: 'schedule change emails',
		choices: ['instant', 'weekly', 'off'],
		fallback: 'instant'
	},
	week: {
		label: 'The week ahead',
		hint: 'One email early in the week about what is coming.',
		stop: 'the weekly email',
		choices: ['instant', 'off'],
		fallback: 'instant'
	},
	news: {
		label: 'Email me team news',
		hint: 'An email when a leader sends a news post to the team. Off keeps it in the hub only.',
		stop: 'team news emails',
		choices: ['instant', 'off'],
		fallback: 'instant'
	},
	academy: {
		label: 'Learning',
		hint: 'Something given to you to learn, and what you have passed.',
		stop: 'learning emails',
		choices: ['instant', 'weekly', 'off'],
		fallback: 'weekly'
	},
	meetings: {
		label: 'Meetings',
		hint: 'A new meeting, or one that moved.',
		stop: 'meeting emails',
		choices: ['instant', 'off'],
		fallback: 'instant'
	},
	gear: {
		label: 'Gear and kit',
		hint: 'Something you reported is fixed, or kit you have out is due back.',
		stop: 'gear emails',
		choices: ['instant', 'off'],
		fallback: 'instant'
	},
	shoots: {
		label: 'Shoots',
		hint: 'A new shoot or an open spot. The day before your own shoot arrives unless this is off.',
		stop: 'shoot emails',
		choices: ['instant', 'weekly', 'off'],
		fallback: 'weekly'
	},
	events: {
		label: 'Events',
		hint: 'A new event or an open place. The day before your own place arrives unless this is off.',
		stop: 'event emails',
		choices: ['instant', 'weekly', 'off'],
		fallback: 'weekly'
	},
	band: {
		label: 'Worship band',
		hint: 'The week ahead for your band seat, a Friday nudge if you have not said yet, and a question when someone who cannot make it suggests you.',
		stop: 'worship band emails',
		choices: ['instant', 'off'],
		fallback: 'instant'
	},
	choir: {
		label: 'Choir',
		hint: 'A note each week about the coming Sunday, one each month, and a question when someone who cannot sing suggests you.',
		stop: 'choir emails',
		choices: ['instant', 'off'],
		fallback: 'instant'
	},
	order: {
		label: 'Order of service and music',
		hint: 'The order of worship, and the music for it, when a worship leader sends them to the people on that service.',
		stop: 'order of service and music emails',
		choices: ['instant', 'off'],
		fallback: 'instant'
	},
	digest: {
		label: 'Monday summary',
		hint: 'One email on Monday with everything set to weekly.',
		stop: 'the Monday summary',
		choices: ['instant', 'off'],
		fallback: 'instant'
	},
	leaders: {
		label: 'Leader alerts',
		hint: 'Things waiting on you as a leader.',
		stop: 'leader alerts',
		choices: ['instant', 'off'],
		fallback: 'instant'
	}
} as const satisfies Record<
	string,
	{
		label: string;
		hint: string;
		stop: string;
		choices: readonly EmailChoice[];
		fallback: EmailChoice;
	}
>;

export type EmailSetting = keyof typeof EMAIL_SETTINGS;

export const isEmailSetting = (v: unknown): v is EmailSetting =>
	typeof v === 'string' && Object.hasOwn(EMAIL_SETTINGS, v);

export const CHOICE_WORDS: Record<EmailChoice, string> = {
	instant: 'As it happens',
	weekly: 'Monday',
	off: 'Off'
};

export const isChoiceFor = (setting: EmailSetting, v: unknown): v is EmailChoice =>
	(EMAIL_SETTINGS[setting].choices as readonly unknown[]).includes(v);
