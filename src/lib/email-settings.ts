// The email settings a person can change (docs/EMAIL-PLAN.md "Settings per person"). Pure: used by
// /my/settings, the "stop these emails" page and the senders. A new kind of email joins one of these
// or adds a row here. Sign-in and cover asks are never in this list: they cannot be turned off.

export type EmailChoice = 'instant' | 'weekly' | 'off';

export const EMAIL_SETTINGS = {
	sunday: {
		label: 'Your Sunday',
		hint: 'The Friday reminder when you are on.',
		stop: 'the Friday reminder',
		fallback: 'instant'
	},
	rota: {
		label: 'Rota changes',
		hint: 'When your own job moves, or a day you could not make is covered.',
		stop: 'rota change emails',
		fallback: 'instant'
	},
	week: {
		label: 'The week ahead',
		hint: 'One email early in the week about what is coming.',
		stop: 'the weekly email',
		fallback: 'instant'
	},
	leaders: {
		label: 'Leader alerts',
		hint: 'Things waiting on you as a leader.',
		stop: 'leader alerts',
		fallback: 'instant'
	}
} as const satisfies Record<
	string,
	{ label: string; hint: string; stop: string; fallback: EmailChoice }
>;

export type EmailSetting = keyof typeof EMAIL_SETTINGS;

export const isEmailSetting = (v: unknown): v is EmailSetting =>
	typeof v === 'string' && Object.hasOwn(EMAIL_SETTINGS, v);
