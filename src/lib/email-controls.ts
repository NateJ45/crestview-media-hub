// Every email the hub sends, as the leaders' controls see it (docs/REFERENCE.md "Email controls"):
// its name, its Worker secret, whether its words and picture can be changed, when it goes, and
// whether it has "Send now". Pure, no bindings. A new kind of email gets a row here.
import { EMAIL_DEFAULTS, EMAIL_LIMITS, EMAIL_TOKENS, type EmailCopy } from './email-templates.js';
import type { SampleKind } from './server/email-samples.js';

export type Schedule = 'weekly' | 'monthly' | 'daily';

export interface EmailControl {
	label: string;
	group: 'Sunday' | 'Team' | 'Shoots and events' | 'Leaders' | 'Always fixed';
	/** When it goes, in words, for kinds without a day and time a leader can set. */
	when: string;
	/** The Worker secrets that switch it on (any one of them). */
	secrets: readonly string[];
	/** Subject, opening, closing and picture can be changed. */
	words: boolean;
	/** A leader can switch it off in the hub. */
	toggle: boolean;
	/** The email drawn for the preview and the test. */
	sample: SampleKind;
	schedule?: { every: Schedule; day: number; hour: number };
	sendNow?: boolean;
	/** On with a sender unless the secret says "off": a leader's own press is the switch (Team news). */
	defaultOn?: boolean;
	/** Off in the hub until a leader switches it on (no stored row reads as off), not on until switched off. */
	offUntilSet?: boolean;
}

const row = (
	label: string,
	group: EmailControl['group'],
	when: string,
	secret: string,
	sample: SampleKind,
	more: Partial<EmailControl> = {}
): EmailControl => ({
	label,
	group,
	when,
	secrets: [secret],
	words: true,
	toggle: true,
	sample,
	...more
});

// Always sent while the hub has a sender (mail.ts): no switch of their own since the Sheet retired.
const FIXED = { words: false, toggle: false, defaultOn: true } as const;

export const EMAIL_CONTROLS = {
	wednesday: row('Wednesday email', 'Sunday', 'Weekly', 'MAIL_WEEK', 'wednesday', {
		schedule: { every: 'weekly', day: 3, hour: 9 },
		sendNow: true
	}),
	friday: row('Friday reminder', 'Sunday', 'Weekly', 'MAIL_FRIDAY', 'friday', {
		schedule: { every: 'weekly', day: 5, hour: 9 }
	}),
	standby: row(
		'Standby and learning note',
		'Sunday',
		'With the Friday reminder',
		'MAIL_FRIDAY',
		'standby'
	),
	special: row(
		'Special service reminder',
		'Sunday',
		'Two days before, from 9 am. It uses the Friday reminder’s words.',
		'MAIL_SPECIAL',
		'special',
		{ words: false }
	),
	// Sent by the hub since the Sheet retired (monthly-mail.ts), under the Friday reminder's secret.
	monthly: row('Monthly update', 'Sunday', 'Monthly', 'MAIL_FRIDAY', 'monthly', {
		schedule: { every: 'monthly', day: 1, hour: 9 }
	}),
	dates: row('Next three months', 'Sunday', 'Monthly', 'MAIL_DATES', 'dates', {
		secrets: ['MAIL_DATES', 'MAIL_POSTER'],
		schedule: { every: 'monthly', day: 25, hour: 9 },
		sendNow: true
	}),
	'away-ask': row(
		'Away dates ask',
		'Sunday',
		'The 1st of March, June, September and December',
		'MAIL_AWAY',
		'away'
	),
	rota: row(
		'Schedule changed',
		'Sunday',
		'When someone’s own job moves',
		'MAIL_ROTA',
		'rota-change'
	),
	// One switch for both: "You are on ..." and the reminder two days before (team-place-mail.ts).
	'team-place': row(
		'Added team: put on a date, and a reminder',
		'Team',
		'When a leader of a team added in the hub puts someone on a date, then two days before it',
		'MAIL_ROTA',
		'team-place',
		// MAIL_ROTA is on already for the AV emails, so a leader has to switch this one on first.
		{ offUntilSet: true }
	),
	swap: row('Swap news', 'Sunday', 'When a swap is asked or settled', 'MAIL_ROTA', 'swap'),
	'cover-ask': row('Cover ask', 'Sunday', 'When a leader asks someone', 'MAIL_COVER', 'cover-ask'),
	'av-cover': row(
		'Can you cover an AV job?',
		'Sunday',
		'Once, when someone who cannot make it suggests them',
		'MAIL_COVER',
		'av-cover'
	),
	covered: row('Cover found', 'Sunday', 'When the open job is filled', 'MAIL_COVER', 'covered'),
	digest: row('Monday summary (news round-up)', 'Team', 'Weekly', 'MAIL_DIGEST', 'digest', {
		schedule: { every: 'weekly', day: 1, hour: 9 },
		sendNow: true
	}),
	news: row('Team news', 'Team', 'When a leader sends a post to the team', 'MAIL_NEWS', 'news', {
		defaultOn: true
	}),
	order: row(
		'Order of service',
		'Team',
		'Only when a worship leader presses Send on a service',
		'MAIL_ORDER',
		'order',
		// Off on a hub that has never seen it: MAIL_ORDER must be exactly "on" AND a leader must switch it on.
		{ words: false, offUntilSet: true }
	),
	music: row(
		'Music for a service',
		'Team',
		'Only when a worship leader presses Send the music on a service',
		'MAIL_ORDER',
		'music',
		// The order's secret with a switch of its own, off until a leader turns it on.
		{ words: false, offUntilSet: true }
	),
	academy: row('Learning', 'Team', 'When something is given or passed', 'MAIL_ACADEMY', 'academy'),
	meeting: row('Meeting', 'Team', 'When a meeting is new or moves', 'MAIL_MEETINGS', 'meeting'),
	welcome: row('Welcome', 'Team', 'Once, when someone joins', 'MAIL_WELCOME', 'welcome'),
	'first-sunday': row(
		'First Sunday',
		'Team',
		'Weekly, for anyone whose first Sunday is coming',
		'MAIL_WELCOME',
		'first-sunday',
		{ schedule: { every: 'weekly', day: 3, hour: 9 } }
	),
	'year-end': row('Year-end thank you', 'Team', '20 December', 'MAIL_YEAR', 'year-end'),
	'fault-fixed': row('Fault fixed', 'Team', 'When it is marked fixed', 'MAIL_GEAR', 'fault-fixed'),
	'kit-due': row(
		'Kit due back',
		'Team',
		'The day before and the day itself',
		'MAIL_GEAR',
		'kit-due'
	),
	'shoot-week': row(
		'Creative week',
		'Shoots and events',
		'Weekly',
		'CREATIVE_EMAILS',
		'shoot-week',
		{ schedule: { every: 'weekly', day: 3, hour: 9 } }
	),
	'band-week': row(
		'Worship band week',
		'Team',
		'Weekly, for anyone with a band seat in the next seven days',
		'BAND_EMAILS',
		'band-week',
		{ schedule: { every: 'weekly', day: 3, hour: 9 } }
	),
	'band-friday': row(
		'Worship band Friday reminder',
		'Team',
		'Weekly, for a band seat not yet confirmed',
		'BAND_EMAILS',
		'band-friday',
		{ schedule: { every: 'weekly', day: 5, hour: 9 } }
	),
	'band-welcome': row(
		'Worship band welcome',
		'Team',
		'Once, when someone joins the band',
		'BAND_EMAILS',
		'band-welcome'
	),
	'band-monthly': row(
		'Worship band month',
		'Team',
		'Monthly, for band people with a seat that month',
		'BAND_EMAILS',
		'band-monthly',
		{ schedule: { every: 'monthly', day: 1, hour: 9 } }
	),
	'band-cover': row(
		'Can you cover a band seat?',
		'Team',
		'Once, when someone who cannot make it suggests them',
		'BAND_EMAILS',
		'band-cover'
	),
	'choir-cover': row(
		'Can you sing that Sunday?',
		'Team',
		'Once, when someone in the choir who cannot make it suggests them',
		'BAND_EMAILS',
		'choir-cover'
	),
	'choir-welcome': row(
		'Choir welcome',
		'Team',
		'Once, when someone is put on the choir list',
		'BAND_EMAILS',
		'choir-welcome'
	),
	'choir-week': row(
		'Choir this Sunday',
		'Team',
		'Weekly, for everyone on the choir list',
		'BAND_EMAILS',
		'choir-week',
		{ schedule: { every: 'weekly', day: 4, hour: 9 } }
	),
	'choir-monthly': row(
		'Choir month',
		'Team',
		'Monthly, for everyone on the choir list',
		'BAND_EMAILS',
		'choir-monthly',
		{ schedule: { every: 'monthly', day: 1, hour: 9 } }
	),
	'shoot-new': row(
		'New shoot or open spot',
		'Shoots and events',
		'When it happens',
		'MAIL_SHOOTS',
		'shoot-new'
	),
	'shoot-tomorrow': row(
		'Shoot tomorrow',
		'Shoots and events',
		'The day before',
		'MAIL_SHOOTS',
		'shoot-tomorrow'
	),
	'event-new': row(
		'New event or open place',
		'Shoots and events',
		'When it happens',
		'MAIL_EVENTS',
		'event-new'
	),
	'event-tomorrow': row(
		'Event tomorrow',
		'Shoots and events',
		'The day before',
		'MAIL_EVENTS',
		'event-tomorrow'
	),
	leaders: row('Leaders’ summary', 'Leaders', 'Daily', 'MAIL_LEADERS', 'leaders', {
		schedule: { every: 'daily', day: 0, hour: 8 }
	}),
	'leader-cant': row(
		'Someone can’t make it',
		'Leaders',
		'As it happens',
		'MAIL_ALERTS',
		'leaders-cant'
	),
	'creative-alert': row(
		'Creative leader alert',
		'Leaders',
		'As it happens',
		'CREATIVE_EMAILS',
		'creative-alert'
	),
	'band-alert': row(
		'Worship band leader alert',
		'Leaders',
		'As it happens',
		'BAND_EMAILS',
		'band-alert'
	),
	'leader-note': row(
		'Email my leader',
		'Leaders',
		'When someone presses Send',
		'MAIL_API_KEY',
		'leader-note',
		{ words: false, defaultOn: true }
	),
	'sign-in': row(
		'Sign-in code',
		'Always fixed',
		'When someone signs in',
		'MAIL_API_KEY',
		'sign-in',
		FIXED
	),
	'sign-in-child': row(
		'Sign-in for a linked child',
		'Always fixed',
		'When a child signs in',
		'MAIL_API_KEY',
		'sign-in-child',
		FIXED
	),
	enquiry: row(
		'Somebody signed up',
		'Always fixed',
		'When the form is sent',
		'MAIL_API_KEY',
		'enquiry',
		FIXED
	)
} satisfies Record<string, EmailControl>;

export type ControlKey = keyof typeof EMAIL_CONTROLS;

export const isControlKey = (v: unknown): v is ControlKey =>
	typeof v === 'string' && Object.hasOwn(EMAIL_CONTROLS, v);

export const controlOf = (key: ControlKey): EmailControl => EMAIL_CONTROLS[key];

/**
 * Is a kind's Worker switch on? Usually one of its secrets is exactly "on"; a `defaultOn` kind is on
 * unless a secret says "off".
 */
export const switchOn = (c: EmailControl, get: (name: string) => string | undefined): boolean =>
	c.defaultOn ? !c.secrets.some((s) => get(s) === 'off') : c.secrets.some((s) => get(s) === 'on');

/** The senders' own kind names that share a control. */
const ALIASES: Record<string, ControlKey> = {
	week: 'wednesday',
	'friday-extra': 'standby',
	'news-now': 'news',
	'team-place-soon': 'team-place',
	'shoot-open': 'shoot-new',
	'event-open': 'event-new'
};

export const controlKeyFor = (kind: string): ControlKey | null =>
	ALIASES[kind] ?? (isControlKey(kind) ? kind : null);

export const WEEKDAYS = [
	'Sunday',
	'Monday',
	'Tuesday',
	'Wednesday',
	'Thursday',
	'Friday',
	'Saturday'
];
/** Days a weekly email may be set to: never Sunday itself. */
export const WEEKLY_DAYS = [1, 2, 3, 4, 5, 6];
export const MONTH_DAYS = Array.from({ length: 28 }, (_, i) => i + 1);

/** The hours a scheduled email may be set to (church time, inside the senders' own window). */
export const hoursFor = (key: ControlKey): number[] => {
	const from = key === 'leaders' ? 8 : 9;
	return Array.from({ length: 20 - from }, (_, i) => from + i);
};

export const hourWords = (h: number) => `${h % 12 || 12} ${h < 12 ? 'am' : 'pm'}`;

export interface Setting {
	enabled: boolean;
	day: number;
	hour: number;
}

/** What is in force for a kind: the leader's stored choice over the built-in one. */
export function settingOf(
	key: ControlKey,
	stored?: { enabled: number; day: number | null; hour: number | null } | null
): Setting {
	const c = controlOf(key);
	return {
		enabled: !c.toggle || (c.offUntilSet ? stored?.enabled === 1 : stored?.enabled !== 0),
		day: stored?.day ?? c.schedule?.day ?? 0,
		hour: stored?.hour ?? c.schedule?.hour ?? 9
	};
}

/** Is a scheduled kind due now, in church time? The senders still keep their own evening cut-off. */
export function dueNow(
	key: ControlKey,
	s: Setting,
	t: { day: string; hour: number; weekday: number }
): boolean {
	const every = controlOf(key).schedule?.every;
	if (t.hour < s.hour) return false;
	if (every === 'weekly') return t.weekday === s.day;
	if (every === 'monthly') return Number(t.day.slice(8)) === s.day;
	return true;
}

export interface Words extends EmailCopy {
	/** A media library id, or empty for the built-in picture (or none). */
	hero: string;
}

const HUB_TOKENS = [
	{ token: '{subject}', means: 'the hub’s own subject line' },
	{ token: '{firstName}', means: "the person's first name" }
];

const isRotaKind = (key: string): key is 'wednesday' | 'friday' | 'monthly' =>
	key === 'wednesday' || key === 'friday' || key === 'monthly';

export const tokensFor = (key: ControlKey) =>
	isRotaKind(key)
		? EMAIL_TOKENS[key]
		: key === 'creative-alert' || key === 'shoot-week'
			? [HUB_TOKENS[0]]
			: HUB_TOKENS;

export const defaultWords = (key: ControlKey): Words => ({
	...(isRotaKind(key) ? EMAIL_DEFAULTS[key] : { subject: '{subject}', intro: '', closing: '' }),
	hero: ''
});

export function readWords(
	key: ControlKey,
	meta: Record<string, unknown> | null | undefined
): Words {
	const d = defaultWords(key);
	const str = (v: unknown, fallback: string) => (typeof v === 'string' ? v : fallback);
	return {
		subject: str(meta?.subject, d.subject).trim() || d.subject,
		intro: str(meta?.intro, d.intro),
		closing: str(meta?.closing, d.closing),
		hero: str(meta?.hero, '')
	};
}

/** Words for the editor when the copy cannot be saved, or null when it is fine. */
export function checkWords(
	key: ControlKey,
	c: EmailCopy
): { field: 'subject' | 'intro' | 'closing'; message: string } | null {
	if (!c.subject.trim()) return { field: 'subject', message: 'The email needs a subject line.' };
	if (c.subject.length > EMAIL_LIMITS.subject)
		return { field: 'subject', message: `Keep the subject under ${EMAIL_LIMITS.subject} letters.` };
	if (/[\r\n]/.test(c.subject.trim()))
		return { field: 'subject', message: 'The subject must be one line.' };
	const known = new Set(tokensFor(key).map((t) => t.token));
	for (const field of ['subject', 'intro', 'closing'] as const) {
		if (field !== 'subject' && c[field].length > EMAIL_LIMITS.text)
			return { field, message: `Keep this under ${EMAIL_LIMITS.text} letters.` };
		for (const m of c[field].match(/\{[^{}]*\}/g) ?? [])
			if (!known.has(m))
				return {
					field,
					message: `${m} does not fill itself in. Use ${[...known].join(' or ')}, or take out the curly brackets.`
				};
	}
	return null;
}
