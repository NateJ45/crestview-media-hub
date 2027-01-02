// Samples of the member emails (docs/REFERENCE.md "Member emails") for the leaders' test send and
// the dev gallery: drawn by the same blocks the senders use (member-blocks.ts), with made-up
// details. Never a real person.
import type { Links } from './member-mail.js';
import { SHARE_DEFAULTS } from '#lib/email-share.js';
import { fineprint, type MailBlock } from './email-kit.js';
import type { Mail } from './mail.js';
import * as b from './member-blocks.js';
import { alertBlocks, cantAlert } from './leader-alerts.js';
import { memberEmail } from './sunday-mail.js';
import { factRows } from './suggested-asks.js';
import { orderBlocks } from './order-mail.js';
import { musicBlocks } from './music-mail.js';
import type { ServiceItem } from '#lib/service-order.js';
import { defaultFieldCard, readyCard, trickyOf } from '#lib/field-cards.js';
import { cheatSheets, learnHref, learnRefs } from '#lib/shoot-learning.js';
import type { MyJob } from './team-sundays.js';

const JOB: MyJob = {
	slot: 'tradSound',
	role: 'Sound',
	service: 'Traditional',
	tone: 'sound',
	time: '11:00',
	arrive: '10:00',
	room: 'Main Sanctuary'
};
const DATE = '2027-03-07';
const suggestedAsk = (part: string, service: string) => (origin: string) => [
	...b.suggestedAskBlocks({
		by: 'Bailey',
		rows: factRows({
			part,
			service,
			date: DATE,
			time: service === 'Contemporary' ? '9:00 am' : '11:00 am',
			by: 'Bailey'
		}),
		yes: `${origin}/my/schedule/${DATE}`,
		no: `${origin}/my/schedule/${DATE}`
	}),
	fineprint('Nothing is saved until you press the button on the page that opens.')
];
const BAND_SEAT: b.BandSeatMail = {
	date: DATE,
	service: 'Contemporary',
	position: 'Keys',
	callTime: '8:15',
	rehearsal: 'Thursday 7 pm',
	songs: [
		{ title: 'Song one', key: 'G' },
		{ title: 'Song two', key: 'D' }
	],
	with: ['Pat (Lead vocals)', 'Jordan (Drums)'],
	confirmed: true
};
const SHOOT = {
	date: '2027-03-11',
	start: '18:30',
	title: 'Youth night',
	place: 'Fellowship Hall'
};
const SHOOT_LIST = `Before people arrive:
! Photo: the room set up, wide (clear space on one side for words. Use: website banner)
Photo: the snack table
During games 6:45:
! Photo: people laughing together (wait for the laugh. Use: posts all year)
Photo: hands and details (no faces needed)
Video: ten seconds of the room`;
const LEARN_TITLES: Record<string, string> = {
	'creative/low-light-basics': 'Low light basics',
	'creative/shot-lists': 'Shot lists',
	'creative/church-photo-rules': 'Church photo rules',
	'photo-101': 'Photo 101'
};
const EVENT = {
	date: '2027-03-20',
	start: '17:00',
	title: 'Spring concert',
	place: 'Main Sanctuary'
};

/** A made-up order for the sample: placeholder names only. */
const orderItem = (
	id: string,
	section: string,
	title: string,
	kind: ServiceItem['kind'],
	who: string,
	length: number,
	extra: Partial<ServiceItem> = {}
): ServiceItem => ({
	id,
	section,
	title,
	kind,
	who,
	length,
	notes: {},
	cues: {},
	songId: null,
	songKey: '',
	setlistId: null,
	...extra
});
const ORDER_ITEMS: ServiceItem[] = [
	orderItem('i1', 'Gathering', 'Welcome', 'word', 'Pat', 120),
	orderItem('i2', 'Gathering', 'Song one', 'song', 'Jordan', 270, { songKey: 'G' }),
	orderItem('i3', 'Word', 'Reading', 'read', 'Sam', 180, {
		notes: { av: 'Reading on the screens' }
	}),
	orderItem('i4', 'Word', 'Sermon', 'talk', 'Pat', 1500),
	orderItem('i5', 'Sending', 'Song two', 'song', 'Jordan', 240, {
		songKey: 'D',
		notes: { worship: 'Last chorus twice' }
	})
];

const CANT = cantAlert(
	{ date: DATE, special: false, note: '' },
	[{ role: 'Sound', service: 'Traditional' }],
	'Away that weekend. I can do the week after.'
);

type Sample = [
	what: string,
	label: string,
	subject: string,
	preheader: string,
	blocks: (origin: string) => MailBlock[]
];

export const MEMBER_SAMPLES = {
	'rota-change': [
		'Schedule change',
		'Schedule',
		'Your Sunday, March 7 changed',
		'You are on: Sound, Traditional.',
		(origin) =>
			b.rotaChangeBlocks({
				origin,
				date: DATE,
				jobs: [JOB],
				changes: ['A leader updated your job for this Sunday.']
			})
	],
	'team-place': [
		'Added team: put on a date',
		'Schedule',
		'You are on Sunday, March 7',
		'Sound, Traditional.',
		(origin) => b.teamPlaceBlocks({ origin, date: DATE, jobs: [JOB], soon: false, answered: false })
	],
	'cover-ask': [
		'Cover ask',
		'Cover',
		'Can you cover Sound on Sunday, March 7?',
		'Tap Yes or No. No sign-in needed.',
		(origin) => [
			...b.coverAskBlocks({
				origin,
				date: DATE,
				jobs: [JOB],
				yes: `${origin}/my`,
				no: `${origin}/my`
			}),
			fineprint('Nothing is saved until you press the button on the page that opens.')
		]
	],
	'av-cover': [
		'Can you cover an AV job?',
		'Cover',
		'Can you do Sound on March 7?',
		'Bailey suggested you. Tap Yes or No. No sign-in needed.',
		suggestedAsk('Sound', 'Traditional')
	],
	covered: [
		'Cover found',
		'Cover',
		'Sunday, March 7: your job is covered',
		'Sound, Traditional is taken care of. Nothing to do.',
		(origin) => b.coveredBlocks({ origin, date: DATE, job: 'Sound', service: 'Traditional' })
	],
	swap: [
		'Swap',
		'Swap',
		'A swap request for Sunday, March 7',
		'Someone asked to swap with you. Either answer is fine.',
		(origin) =>
			b.swapBlocks({
				origin,
				date: DATE,
				jobs: [JOB],
				line: 'Someone asked to swap with you. Either answer is fine.'
			})
	],
	special: [
		'Special service reminder',
		'Reminder',
		'In two days: Christmas Eve',
		'Your job and when to arrive.',
		// email-samples.ts draws this one with the Friday builder, as the real send does.
		() => []
	],
	standby: [
		'Friday standby note',
		'This Sunday',
		'On standby, Sunday, March 7',
		'You are free that day and could step in if someone cannot come. Nothing to do unless asked.',
		(origin) =>
			b.extraBlocks({
				origin,
				date: DATE,
				kind: 'standby',
				line: 'You are free that day and could step in if someone cannot come. Nothing to do unless asked.'
			})
	],
	news: [
		'Team news, sent to the team',
		'Team news',
		'New in-ear packs in the booth',
		'Team news',
		(origin) =>
			b.newsBlocks({
				origin,
				path: '/my/news',
				body: b.newsBodyBlocks(
					'The new packs are charged and labelled.\n\nBefore Sunday:\n\n- Try yours at rehearsal\n- Say how it sounds'
				)
			})
	],
	order: [
		'Order of service, sent by a worship leader',
		'Order of service',
		'Order of service: Contemporary, March 7',
		'The order for Contemporary, March 7, 9:00 am.',
		(origin) =>
			orderBlocks({
				about: { title: 'Contemporary', date: DATE, time: '9:00 am' },
				items: ORDER_ITEMS,
				note: 'Two new songs this week. Thanks for being there.',
				senderFirst: 'Pat',
				printHref: `${origin}/go/order/sample`
			})
	],
	music: [
		'Music for a service, sent by a worship leader',
		'Music',
		'Music: Contemporary, March 7',
		'The songs, keys and files for Contemporary, March 7, 9:00 am.',
		(origin) =>
			musicBlocks({
				origin,
				date: DATE,
				note: 'The recordings are only to learn your part.',
				senderFirst: 'Pat',
				songs: [
					{
						title: 'Song one',
						key: 'G',
						who: 'Jordan',
						note: 'Last chorus twice',
						files: [
							{ id: 'sample-1', words: 'Chord chart, key of G', url: '' },
							{ id: 'sample-2', words: 'Recording, Alto', url: '' }
						]
					},
					{ title: 'Song two', key: 'D', who: '', note: '', files: [] }
				]
			})
	],
	academy: [
		'Learning given to you',
		'Learning',
		'Something to learn: Sound basics',
		'A leader added this to your list. Take it whenever you have time.',
		(origin) =>
			b.academyBlocks({
				origin,
				path: '/my/learn',
				line: 'A leader added this to your list. Take it whenever you have time.'
			})
	],
	meeting: [
		'Meeting',
		'Meeting',
		'Meeting: Team huddle, March 10',
		'March 10, 7:00 pm to 8:00 pm, Fellowship Hall',
		(origin) =>
			b.meetingBlocks({
				origin,
				path: '/my/for-you?item=meeting%3Asample',
				card: {
					date: '2027-03-10',
					start: '19:00',
					title: 'Team huddle',
					place: 'Fellowship Hall'
				}
			})
	],
	'fault-fixed': [
		'Fault fixed',
		'Gear',
		'Fixed: Camera 2',
		'What you reported is marked fixed. Thank you for saying.',
		(origin) => b.faultBlocks({ origin })
	],
	'kit-due': [
		'Kit due back',
		'Kit',
		'Camera bag is due back tomorrow',
		'When it is back, mark it returned.',
		(origin) => b.kitBlocks({ origin, item: 'Camera bag', due: DATE })
	],
	'shoot-new': [
		'New shoot or open spot',
		'Shoots',
		'New shoot: Youth night, March 11',
		'March 11, 6:30 pm, Fellowship Hall',
		(origin) => b.placeBlocks({ origin, type: 'shoot', mine: false, card: SHOOT })
	],
	'shoot-tomorrow': [
		'Shoot tomorrow',
		'Shoot',
		'Tomorrow: Youth night',
		'6:30 pm, Fellowship Hall',
		(origin) =>
			b.shootListBlocks({
				origin,
				id: 'sample',
				job: 'photo',
				card: SHOOT,
				end: '20:30',
				uploadBy: '2027-03-14',
				brief: SHOOT_LIST,
				settings: readyCard(defaultFieldCard('photo')).settings,
				tricky: trickyOf(readyCard(defaultFieldCard('photo')), ['low-light', 'candids']),
				learning: {
					sheets: cheatSheets('photo', ['low-light', 'candids'], 'sample'),
					guides: learnRefs('photo', ['low-light'], true).map((r) => ({
						title: r.title ?? LEARN_TITLES[r.slug],
						note: r.note,
						href: learnHref(r)
					}))
				}
			})
	],
	'event-new': [
		'New event or open place',
		'Events',
		'New event: Spring concert, March 20',
		'March 20, 5:00 pm, Main Sanctuary',
		(origin) => b.placeBlocks({ origin, type: 'event', mine: false, card: EVENT })
	],
	'event-tomorrow': [
		'Event tomorrow',
		'Event',
		'Tomorrow: Sound at Spring concert',
		'5:00 pm, Main Sanctuary',
		(origin) => b.placeBlocks({ origin, type: 'event', mine: true, card: EVENT })
	],
	welcome: [
		'Welcome',
		'Welcome',
		'Welcome to the team',
		'Your first steps.',
		(origin) => b.welcomeBlocks({ origin, leaders: 'Alex or Pat' })
	],
	'first-sunday': [
		'First Sunday',
		'First Sunday',
		'Your first Sunday',
		'When to arrive and who to find.',
		(origin) => b.firstSundayBlocks({ origin, date: DATE, buddy: 'Jordan' })
	],
	digest: [
		'Monday summary',
		'Monday summary',
		'Your Monday summary',
		'New in-ear packs in the booth',
		(origin) =>
			b.digestBlocks({
				origin,
				rows: [
					{ title: 'New in-ear packs in the booth', line: 'Team news' },
					{ title: 'Sound basics added to your list', line: 'Learning' }
				],
				waiting: ['Camera basics']
			})
	],
	'leaders-cant': [
		"Leaders: can't make it",
		'Leaders',
		CANT.subject,
		CANT.lines[0],
		(origin) => alertBlocks(origin, CANT)
	],
	leaders: [
		"Leaders' morning summary",
		'Leaders',
		'3 waiting on you',
		'What needs a leader, as counts.',
		(origin) =>
			b.leadersBlocks({
				origin,
				counts: [
					['Gap', 2],
					['Fault', 1]
				]
			})
	],
	dates: [
		'Next three months',
		'Schedule',
		'Your next three months',
		'Where you are down to serve.',
		(origin) =>
			b.datesBlocks({
				origin,
				month: '2027-03',
				dates: [
					{ date: DATE, jobs: 'Sound, Traditional' },
					{ date: '2027-04-04', jobs: 'ProPresenter, Contemporary' }
				],
				subscribe: true
			})
	],
	away: [
		'Away dates ask',
		'Schedule',
		'Any dates you will be away?',
		'Press the days on the month on My Schedule.',
		(origin) => b.awayBlocks({ origin })
	],
	'band-week': [
		'Worship band week',
		'Worship band',
		'Your band seat this week: March 7',
		'Your seat, the call, the rehearsal and the set.',
		(origin) => b.bandWeekBlocks({ origin, seats: [BAND_SEAT] })
	],
	'band-friday': [
		'Worship band Friday reminder',
		'Worship band',
		'Will you be there on March 7?',
		'A quick answer helps the leaders plan.',
		(origin) => b.bandFridayBlocks({ origin, seats: [{ ...BAND_SEAT, confirmed: false }] })
	],
	'band-welcome': [
		'Worship band welcome',
		'Worship band',
		'Welcome to the band',
		'How the band side of the hub works.',
		(origin) => b.bandWelcomeBlocks({ origin, leaders: 'Pat' })
	],
	'band-monthly': [
		'Worship band month',
		'Worship band',
		'Your band month: March',
		'Your seats and how the band looks.',
		(origin) =>
			b.bandMonthlyBlocks({
				origin,
				monthName: 'March',
				seats: [{ date: DATE, service: 'Contemporary', position: 'Keys' }],
				open: 2,
				declined: 3,
				covered: 2
			})
	],
	'band-cover': [
		'Can you cover a band seat?',
		'Worship band',
		'Can you do Keys on March 7?',
		'Bailey suggested you. Tap Yes or No. No sign-in needed.',
		suggestedAsk('Keys', 'Contemporary')
	],
	'choir-cover': [
		'Can you sing that Sunday?',
		'Choir',
		'Can you sing on March 7?',
		'Bailey suggested you. Tap Yes or No. No sign-in needed.',
		suggestedAsk('Choir', 'Traditional')
	],
	'choir-welcome': [
		'Choir welcome',
		'Choir',
		'Welcome to the choir list',
		'What the choir emails are.',
		(origin) => b.choirWelcomeBlocks({ origin })
	],
	'choir-week': [
		'Choir this Sunday',
		'Choir',
		'The choir this Sunday: March 7',
		'The date, the times and the order.',
		(origin) =>
			b.choirWeekBlocks({
				origin,
				date: DATE,
				services: [
					{ name: 'Contemporary', time: '9:00 am' },
					{ name: 'Traditional', time: '11:00 am' }
				],
				orders: [
					{
						service: 'Contemporary',
						titles: ['Call to worship', 'Anthem', 'Sermon', 'Benediction']
					}
				]
			})
	],
	'choir-monthly': [
		'Choir month',
		'Choir',
		'The choir in March',
		"The month's Sundays and times.",
		(origin) =>
			b.choirMonthlyBlocks({
				origin,
				monthName: 'March',
				sundays: [
					{
						date: DATE,
						services: [
							{ name: 'Contemporary', time: '9:00 am' },
							{ name: 'Traditional', time: '11:00 am' }
						]
					}
				],
				news: 2
			})
	],
	'band-alert': [
		'Worship band leader alert',
		'Worship band',
		"Sam can't make Keys on March 7",
		"Sam can't make Keys on March 7. The seat is open until someone has it.",
		(origin) =>
			b.bandAlertBlocks({
				origin,
				line: "Sam can't make Keys on March 7. The seat is open until someone has it.",
				path: `/my/schedule/${DATE}?tab=people`,
				button: 'Open the service',
				rows: [
					['Reason', 'Away that weekend'],
					['They suggested', 'Jordan']
				]
			})
	],
	'leader-note': [
		'Email my leader',
		'AV leaders',
		'A note from Sam about March 7',
		'Could I swap to the later service?',
		(origin) =>
			b.leaderNoteBlocks({
				origin,
				name: 'Sam',
				date: DATE,
				what: 'Sound, Traditional, 11:00 am',
				words: 'Could I swap to the later service? I have to leave by noon.',
				guardian: false
			}).blocks
	],
	'year-end': [
		'Year-end thank you',
		'Thank you',
		'Thank you for 2026',
		'Your year with the team.',
		(origin) => b.yearBlocks({ origin, year: '2026', served: 12 })
	]
} satisfies Record<string, Sample>;

export type MemberSampleKind = keyof typeof MEMBER_SAMPLES;

const LEADER_ONLY: MemberSampleKind[] = ['leaders', 'leaders-cant', 'band-alert', 'leader-note'];

export function memberSample(
	kind: MemberSampleKind,
	to: string,
	origin: string,
	stop: string,
	own: Pick<Links, 'words' | 'hero' | 'share'> = {}
): Mail {
	const [, label, subject, preheader, blocks] = MEMBER_SAMPLES[kind] as Sample;
	const unsubscribe = stop.startsWith('https://') ? stop : undefined;
	const share = own.share === undefined ? SHARE_DEFAULTS : own.share;
	return {
		to,
		tag: kind,
		...memberEmail({
			subject,
			preheader,
			label,
			heading: subject,
			blocks: blocks(origin),
			why: 'A sample of this email, with made-up details.',
			links: {
				...own,
				share: LEADER_ONLY.includes(kind) ? null : share,
				firstName: 'Sam',
				origin,
				unsubscribe,
				settings: `${origin}/my/settings#email`
			}
		})
	};
}
