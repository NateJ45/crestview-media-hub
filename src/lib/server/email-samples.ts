// Every email the hub sends, drawn with placeholder data (docs/REFERENCE.md "Hub mail", "Seeing and
// testing the emails"). Two readers: the dev-only gallery (/dev/emails, every email in light and
// dark at phone and desktop widths) and the leaders' "Send me a test of each" on /admin/emails,
// which sends these to the signed-in leader's own address only. Placeholder names, made-up
// shoots and a made-up enquiry: never a real person, address or picture of someone named.
import {
	cardCalendar,
	dayCalendar,
	meetingCalendar,
	myEventEvent,
	oneEventCalendar,
	openEventCalendar,
	openShootCalendar,
	shootEvent
} from './calendar-feed.js';
import type { Words } from '#lib/email-controls.js';
import type { HeroPicture, ShareBlock } from './email-kit.js';
import { SHARE_DEFAULTS } from '#lib/email-share.js';
import { alertMail, shootWeekMail, type Week } from './creative-mail.js';
import { staticHero, HERO_FOR } from './email-hero.js';
import { buildFriday, buildMonthly, buildWednesday, type PreviewRow } from './email-previews.js';
import { enquiryMail, signInMail } from './hub-mail.js';
import type { Mail } from './mail.js';
import { MEMBER_SAMPLES, memberSample, type MemberSampleKind } from './member-samples.js';
import { mailJobs } from './mail-words.js';
import type { MyJob } from './team-sundays.js';
import { SCHEDULE_DESK } from '#lib/schedule-link.js';

/** Placeholder names only: this Sunday and the next four, for the Wednesday sample. */
const SAMPLE_WEEKS = ['2027-03-07', '2027-03-14', '2027-03-21', '2027-03-28', '2027-04-04'].map(
	(date, n) => {
		const who = [
			['Sam', 'Jordan', 'Pat', 'Alex', 'Jordan', 'Sam'],
			['Pat', 'Jordan', 'Sam', '', 'Jordan', 'Alex'],
			['Alex', 'Pat', 'Sam', 'Jordan', 'Sam', 'Pat'],
			['Jordan', 'Sam', 'Pat', 'Alex', 'Pat', 'Sam'],
			['Sam', 'Alex', 'Jordan', 'Pat', 'Alex', 'Jordan']
		][n];
		// As the hub lists them: the earlier service first.
		const jobs = [
			['Sound', 'Contemporary', 'sound'],
			['ProPresenter', 'Contemporary', 'pp'],
			['Sound', 'Traditional', 'sound'],
			['ProPresenter', 'Traditional', 'pp'],
			['Stream', 'Traditional', 'stream'],
			['Camera', 'Traditional', 'cam']
		];
		return {
			date,
			jobs: jobs.map(([role, service, tone], i) => ({
				role,
				service,
				tone,
				who: who[i],
				mine: n === 0 && who[i] === 'Sam' && i === 0
			}))
		};
	}
);

const OWN_KINDS = [
	'sign-in',
	'sign-in-child',
	'enquiry',
	'friday',
	'wednesday',
	'monthly',
	'shoot-week',
	'creative-alert'
] as const;
const MEMBER_KINDS = Object.keys(MEMBER_SAMPLES) as MemberSampleKind[];
export const SAMPLE_KINDS = [...OWN_KINDS, ...MEMBER_KINDS] as const;
export type SampleKind = (typeof OWN_KINDS)[number] | MemberSampleKind;
export const isSampleKind = (v: unknown): v is SampleKind =>
	(SAMPLE_KINDS as readonly unknown[]).includes(v);

/** What each sample is, for the gallery and the test-send list. */
export const SAMPLE_WORDS: Record<SampleKind, string> = {
	...(Object.fromEntries(MEMBER_KINDS.map((k) => [k, MEMBER_SAMPLES[k][0]])) as Record<
		MemberSampleKind,
		string
	>),
	'sign-in': 'Sign-in code',
	'sign-in-child': 'Sign-in for a linked child (to the guardian)',
	enquiry: 'Somebody signed up (to the leaders)',
	friday: 'Friday reminder',
	wednesday: 'Wednesday email',
	monthly: 'Monthly email',
	'shoot-week': 'Creative week',
	'creative-alert': 'Creative leader alert'
};

/** A Sunday about ten days ahead, as yyyy-MM-dd. */
function nextSunday(now: Date): string {
	const d = new Date(now.getTime() + 7 * 86_400_000);
	d.setUTCDate(d.getUTCDate() + ((7 - d.getUTCDay()) % 7));
	return d.toISOString().slice(0, 10);
}
const addDays = (iso: string, n: number) =>
	new Date(Date.parse(`${iso}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

const SOUND: MyJob = {
	slot: 'tradSound',
	role: 'Sound',
	service: 'Traditional',
	tone: 'sound',
	time: '11:00',
	arrive: '10:00',
	room: 'Main Sanctuary'
};
const SLIDES: MyJob = {
	slot: 'contPro',
	role: 'ProPresenter',
	service: 'Contemporary',
	tone: 'pp',
	time: '9:00',
	arrive: '8:15',
	room: 'Middle Sanctuary'
};
/** Both, the earlier service first, as every card and email lists them. */
const JOBS: MyJob[] = [SLIDES, SOUND];

/** The made-up calendar file each dated sample carries, built as the real senders build theirs. */
function sampleCalendar(kind: SampleKind, now: Date): Mail['attachments'] {
	const sunday = nextSunday(now);
	const card = { id: sunday, date: sunday, note: '', special: false, jobs: [SOUND] };
	const place = { date: sunday, start: '18:30', endTime: '', place: 'Fellowship Hall' };
	const shoot = { ...place, id: 'sample', title: 'Youth night', status: 'open' } as Parameters<
		typeof openShootCalendar
	>[0];
	const held = { ...shoot, claims: [{ person: 'Sam', job: 'Photo' }] } as unknown as typeof shoot;
	const event = { ...place, id: 'sample', title: 'Spring concert' } as Parameters<
		typeof openEventCalendar
	>[0];
	const files: Partial<Record<SampleKind, () => string | null>> = {
		friday: () => cardCalendar(card, now),
		wednesday: () => cardCalendar(card, now),
		special: () => cardCalendar({ ...card, special: true, note: 'Christmas Eve' }, now),
		'rota-change': () => cardCalendar(card, now),
		'team-place': () => cardCalendar(card, now),
		'cover-ask': () => cardCalendar(card, now, true),
		standby: () => dayCalendar(sunday, 'standby', 'On standby', now),
		'first-sunday': () => dayCalendar(sunday, 'first', 'your first Sunday', now),
		'shoot-week': () => oneEventCalendar((stamp) => shootEvent(held, 'Sam', stamp), now),
		'shoot-new': () => openShootCalendar(shoot, now),
		'shoot-tomorrow': () => oneEventCalendar((stamp) => shootEvent(held, 'Sam', stamp), now),
		'event-new': () => openEventCalendar(event, now),
		'event-tomorrow': () =>
			oneEventCalendar((stamp) => myEventEvent({ event, roles: ['Sound'] }, stamp), now),
		meeting: () =>
			meetingCalendar(
				{
					slug: 'sample',
					title: 'Team huddle',
					date: sunday,
					start: '19:00',
					end: '20:00',
					place: 'Fellowship Hall',
					note: ''
				} as Parameters<typeof meetingCalendar>[0],
				now
			)
	};
	const content = files[kind]?.();
	return content ? [{ filename: 'sample.ics', contentType: 'text/calendar', content }] : undefined;
}

/** One sample email to `to`. `origin` is where its pictures and links point. */
export function sampleMail(
	kind: SampleKind,
	to: string,
	origin: string,
	now = new Date(),
	stop = `${origin}/go/stop/sample`,
	own: Parameters<typeof drawSample>[5] = {}
): Mail {
	const mail = drawSample(kind, to, origin, now, stop, own);
	const attachments = sampleCalendar(kind, now);
	return attachments ? { ...mail, attachments } : mail;
}

function drawSample(
	kind: SampleKind,
	to: string,
	origin: string,
	now = new Date(),
	stop = `${origin}/go/stop/sample`,
	/** The leaders' words and picture (email-controls.ts); none = the built-in ones. */
	own: { words?: Words | null; hero?: HeroPicture | null; share?: ShareBlock | null } = {}
): Mail {
	const copy = own.words ?? undefined;
	// Left out, the built-in invite; null is a leader's "off".
	const share = own.share === undefined ? SHARE_DEFAULTS : own.share;
	const foot = {
		unsubscribe: stop.startsWith('https://') ? stop : undefined,
		settings: `${origin}/my/settings#email`,
		share
	};
	const sunday = nextSunday(now);
	const row: PreviewRow = {
		date: sunday,
		special: false,
		note: '',
		times: [
			{ service: 'Contemporary', time: '9:00' },
			{ service: 'Traditional', time: '11:00' }
		]
	};
	const links = {
		confirm: `${origin}/my`,
		cant: `${origin}/my`,
		checklist: `${origin}/my/schedule/next`,
		sunday: `${origin}/my/schedule/next`
	};
	const asMail = (p: { subject: string; html: string; text: string }, tag: string): Mail => ({
		to,
		subject: p.subject,
		html: p.html,
		text: p.text,
		tag,
		unsubscribe: stop.startsWith('https://') ? stop : undefined
	});
	// The real special-service reminder is the Friday one, on a special day.
	if (kind === 'special') {
		const built = buildFriday({
			name: 'Sam',
			row: { ...row, special: true, note: 'Christmas Eve, 7:00 pm' },
			// As the hub holds it: the time is in the note, never on the job.
			jobs: mailJobs({ date: sunday, special: true, note: 'Christmas Eve, 7:00 pm' }, [
				{ ...SOUND, time: null, arrive: null }
			]),
			links,
			origin,
			copy,
			extras: { hero: own.hero ?? staticHero(origin, HERO_FOR.friday), ...foot }
		})!;
		return asMail(built, 'special');
	}
	if (Object.hasOwn(MEMBER_SAMPLES, kind))
		return memberSample(kind as MemberSampleKind, to, origin, stop, { ...own, share });
	switch (kind as (typeof OWN_KINDS)[number]) {
		case 'sign-in':
			return signInMail({
				to,
				url: `${origin}/sign-in`,
				code: '482913',
				name: 'Sam',
				linkSeconds: 1200,
				codeSeconds: 600
			});
		case 'sign-in-child':
			return signInMail({
				to,
				url: `${origin}/sign-in`,
				code: '730264',
				child: 'Jordan',
				linkSeconds: 1200,
				codeSeconds: 600
			});
		case 'enquiry':
			return enquiryMail(
				{
					id: 1,
					createdAt: now.toISOString(),
					name: 'Pat Example',
					contact: 'pat@example.org',
					job: 'sound',
					jobs: ['sound', 'photo'],
					sunday: null,
					question: 'Do I need to know anything about sound desks first?'
				},
				to,
				origin
			);
		case 'friday':
			return asMail(
				buildFriday({
					name: 'Sam',
					row,
					jobs: JOBS,
					links,
					origin,
					copy,
					extras: { hero: own.hero ?? staticHero(origin, HERO_FOR.friday), ...foot }
				})!,
				'friday'
			);
		case 'wednesday':
			return asMail(
				buildWednesday({
					row,
					jobs: [SOUND],
					open: 2,
					filled: { filled: 9, total: 11 },
					links,
					name: 'Sam',
					upcoming: SAMPLE_WEEKS,
					news: [
						{ title: 'New in-ear packs in the booth', href: `${origin}/my/news` },
						{ title: 'Christmas Eve schedule is up', href: `${origin}/my/news` }
					],
					newsHref: `${origin}/my/news`,
					origin,
					copy,
					extras: { hero: own.hero ?? staticHero(origin, HERO_FOR.wednesday), ...foot }
				}),
				'wednesday'
			);
		case 'monthly':
			return asMail(
				buildMonthly({
					name: 'Sam',
					month: new Date(now).toLocaleDateString('en-US', { month: 'long', timeZone: 'UTC' }),
					stats: { fillRate: 86, open: 5, onRota: 24, trained: 19 },
					sundays: [
						{ date: sunday, jobs: [SOUND] },
						{ date: addDays(sunday, 14), jobs: [SLIDES] }
					],
					myUrl: `${origin}/my`,
					origin,
					copy,
					extras: { hero: own.hero ?? staticHero(origin, HERO_FOR.monthly), ...foot }
				}),
				'monthly'
			);
		case 'shoot-week': {
			const wed = addDays(sunday, -4);
			const week: Week = {
				from: wed,
				shoots: [
					{
						id: 's1',
						date: addDays(wed, 1),
						start: '18:30',
						title: 'Youth night',
						place: 'Fellowship Hall',
						spots: 2,
						people: []
					},
					{
						id: 's2',
						date: sunday,
						start: '10:45',
						title: 'Baptism Sunday',
						place: 'Main Sanctuary',
						spots: 0,
						people: ['sam']
					}
				],
				slots: [{ date: sunday, job: 'photo', person: 'Sam' }],
				open: [{ date: addDays(sunday, 7), job: 'video' }],
				cover: { photo: { filled: 3, total: 4 }, video: { filled: 2, total: 4 } }
			};
			return shootWeekMail(week, { person: 'Sam', rota: 'Sam', to }, origin, {
				words: own.words,
				hero: own.hero ?? staticHero(origin, HERO_FOR['shoot-week']),
				...foot
			})!;
		}
		case 'creative-alert':
			return alertMail(
				{
					kind: 'cant',
					ref: 'sample',
					subject: `Cover needed: Photo, ${new Date(`${sunday}T12:00:00Z`).toLocaleDateString('en-US', { month: 'long', day: 'numeric', timeZone: 'UTC' })}`,
					text: "Sam can't make Photo that Sunday.",
					path: SCHEDULE_DESK,
					button: 'Open the Schedule'
				},
				to,
				origin,
				{ words: own.words, hero: own.hero, unsubscribe: stop }
			);
	}
}
