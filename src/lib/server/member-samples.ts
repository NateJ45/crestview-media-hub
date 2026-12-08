// Samples of the member emails (docs/REFERENCE.md "Member emails") for the leaders' test send and
// the dev gallery: the same frame the senders use, with placeholder words. Never a real person.
import type { Links } from './member-mail.js';
import { button, para } from './email-kit.js';
import type { Mail } from './mail.js';
import { memberEmail } from './sunday-mail.js';

/** kind: [what it is, label, subject, the words, button] */
export const MEMBER_SAMPLES = {
	'rota-change': [
		'Rota change',
		'Rota',
		'Your Sunday March 7 changed',
		'You are on: Sound.',
		'See your Sundays'
	],
	'cover-ask': [
		'Cover ask',
		'Cover',
		'Can you cover Sound on March 7?',
		'Answer here without signing in. The ask closes after 48 hours.',
		'Answer'
	],
	covered: [
		'Cover found',
		'Cover',
		'March 7 is covered',
		'Someone has taken the job. Nothing else to do.',
		'See your Sundays'
	],
	swap: ['Swap', 'Swap', 'Your swap for March 7', 'A swap is waiting for your answer.', 'Open it'],
	special: [
		'Special service reminder',
		'Reminder',
		'In two days: Christmas Eve',
		'You are on: Camera.',
		'See the day'
	],
	standby: [
		'Friday standby note',
		'Standby',
		'You are standby on Sunday',
		'Keep your phone handy.',
		'See the day'
	],
	news: [
		'Team news, "Email now"',
		'Team news',
		'New in-ear packs in the booth',
		'Placeholder words from a news item.',
		'Read it in the hub'
	],
	academy: [
		'Learning given to you',
		'Learning',
		'Something to learn: Sound basics',
		'A leader added this to your list. Take it whenever you have time.',
		'Open it'
	],
	meeting: [
		'Meeting',
		'Meeting',
		'Meeting: Team huddle, March 10',
		'7:00 PM, Fellowship Hall',
		'Say if you can come'
	],
	'fault-fixed': [
		'Fault fixed',
		'Gear',
		'Fixed: Camera 2',
		'What you reported is marked fixed. Thank you for saying.',
		'See your reports'
	],
	'kit-due': [
		'Kit due back',
		'Kit',
		'Camera bag is due back tomorrow',
		'When it is back, mark it returned on the kit page.',
		'Open the kit page'
	],
	'shoot-new': [
		'New shoot or open spot',
		'Shoots',
		'New shoot: Youth night, March 11',
		'6:30 PM, Fellowship Hall',
		'See the shoot board'
	],
	'shoot-tomorrow': [
		'Shoot tomorrow',
		'Shoot',
		'Tomorrow: Youth night',
		'6:30 PM, Fellowship Hall',
		'Open the shoot'
	],
	'event-new': [
		'New event or open place',
		'Events',
		'New event: Spring concert, March 20',
		'5:00 PM, Main Sanctuary',
		'See the events'
	],
	'event-tomorrow': [
		'Event tomorrow',
		'Event',
		'Tomorrow: Sound at Spring concert',
		'5:00 PM, Main Sanctuary',
		'Open the event'
	],
	welcome: [
		'Welcome',
		'Welcome',
		'Welcome to the team',
		'Sign in with this email address to see your Sundays and your first steps.',
		'Open the hub'
	],
	'first-sunday': [
		'First Sunday',
		'First Sunday',
		'Your first Sunday',
		'March 7. Sam is with you. The page says when to arrive.',
		'Read before you come'
	],
	digest: [
		'Monday summary',
		'Monday summary',
		'Your Monday summary',
		'New in-ear packs in the booth: Team news',
		'Open the hub'
	],
	'leaders-cant': [
		"Leaders: can't make it",
		'Leaders',
		'Sound is open on March 7',
		'Someone cannot make it.',
		'Find cover'
	],
	leaders: [
		"Leaders' morning summary",
		'Leaders',
		'3 waiting on you',
		'Gap: 2. Fault: 1.',
		'Open Needs you'
	],
	dates: [
		'Next three months',
		'Rota',
		'Your next three months',
		'March 7: Sound. April 4: Sound.',
		'See the month to print'
	],
	away: [
		'Away dates ask',
		'Rota',
		'Any dates you will be away?',
		'Add them now and the next draft leaves them free.',
		'Add away dates'
	],
	'year-end': [
		'Year-end thank you',
		'Thank you',
		'Thank you for 2026',
		'You served 12 Sundays this year. Thank you.',
		'Open the hub'
	]
} as const satisfies Record<string, readonly [string, string, string, string, string]>;

export type MemberSampleKind = keyof typeof MEMBER_SAMPLES;

export function memberSample(
	kind: MemberSampleKind,
	to: string,
	origin: string,
	stop: string,
	own: Pick<Links, 'words' | 'hero'> = {}
): Mail {
	const [, label, subject, words, act] = MEMBER_SAMPLES[kind];
	const unsubscribe = stop.startsWith('https://') ? stop : undefined;
	return {
		to,
		tag: kind,
		...memberEmail({
			subject,
			preheader: words,
			label,
			heading: subject,
			blocks: [para(words), button(act, `${origin}/my`)],
			why: 'A sample of this email, with made-up details.',
			links: {
				...own,
				firstName: 'Sam',
				origin,
				unsubscribe,
				settings: `${origin}/my/settings#email`
			}
		})
	};
}
