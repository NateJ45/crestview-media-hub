// The pure rules of push: when a phone may buzz, which items may be sent, what the words say
// and which push services the hub will talk to. No bindings. docs/REFERENCE.md "Install and push".
//
// The words: a short title and line with no other person's name, no contact details and no
// rota detail beyond the reader's own jobs. So a kind whose item mentions someone else gets
// fixed words here, never the item's.
import { KIND_META, kindMeta, noticeLink, type ForYouKind, type NoticeItem } from './notices.js';
import { shortDay } from './search/dates.js';

export const CHURCH_TZ = 'America/New_York';
/** Quiet from 9pm to 8am, church time. */
export const QUIET_FROM = 21;
export const QUIET_TO = 8;
/** Except Sunday morning, around the services: from 6am to 1pm nothing is held. */
export const SUNDAY_OPEN = { from: 6, to: 13 };
const clock = (h: number) => `${h % 12 || 12}${h < 12 ? 'am' : 'pm'}`;
/** The quiet hours in words, made from the rule itself so they can never say anything else. */
export const QUIET_WORDS = `from ${clock(QUIET_FROM)} to ${clock(QUIET_TO)}, or until ${clock(SUNDAY_OPEN.from)} on a Sunday`;
/** Notifications one person may get in a church-time day. */
export const DAILY_CAP = 4;
/** One notification on the phone and one waiting at the push service, never a pile. */
export const TAG = 'hub';

export interface ChurchTime {
	/** YYYY-MM-DD in the church's time zone. */
	day: string;
	/** 0 = Sunday. */
	weekday: number;
	/** 0 to 23. */
	hour: number;
}

export function churchTime(now: Date): ChurchTime {
	const parts = new Intl.DateTimeFormat('en-US', {
		timeZone: CHURCH_TZ,
		year: 'numeric',
		month: '2-digit',
		day: '2-digit',
		hour: '2-digit',
		hourCycle: 'h23',
		weekday: 'short'
	}).formatToParts(now);
	const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
	return {
		day: `${get('year')}-${get('month')}-${get('day')}`,
		weekday: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(get('weekday')),
		hour: Number(get('hour'))
	};
}

/** True while notifications are held back (they go with the next run after). */
export function isQuiet(now: Date): boolean {
	const t = churchTime(now);
	if (t.weekday === 0 && t.hour >= SUNDAY_OPEN.from && t.hour < SUNDAY_OPEN.to) return false;
	return t.hour >= QUIET_FROM || t.hour < QUIET_TO;
}

/**
 * May this item go to a phone: its kind says so, it is still unread, and it needs the person
 * (a change to their own jobs is the one heads-up that goes; an answered meeting or a
 * confirmed Sunday has become quiet and does not).
 */
export function pushable(item: Pick<NoticeItem, 'kind' | 'priority' | 'unread'>): boolean {
	if (!item.unread || !kindMeta(item.kind).push) return false;
	return (
		item.priority === 'answer' ||
		(item.kind === 'sunday' && item.priority === 'heads') ||
		// A step of the lead-up to your own shoot (shoot-reminders.ts): a heads-up that may go.
		(item.kind === 'shoot-reminder' && item.priority === 'heads') ||
		// The order of a service you are on changed after it was shown (order-alerts.ts).
		(item.kind === 'order-change' && item.priority === 'heads') ||
		// The music a worship leader sent you (music-sends.ts).
		(item.kind === 'music-sent' && item.priority === 'heads') ||
		// A news post a leader sent to the team with the phone tick (news-send.ts).
		(item.kind === 'news-push' && item.priority === 'heads')
	);
}

export interface PushMessage {
	title: string;
	body: string;
	/** A path on the hub. */
	url: string;
	/**
	 * The one button under the notification, where the phone or computer has buttons (not iPhone).
	 * It opens the same page as a tap on the notification: it never answers anything by itself.
	 */
	action?: string;
	/** True = replace the one on screen without buzzing again (ordinary chat in a busy room). */
	silent?: boolean;
}

/** The chat room a chat item's key points at, as the page that holds the message. */
function roomPath(key: string): string | null {
	const m = /^chat-[a-z]+:(\d+):[^|]*\|(.+)$/.exec(key);
	return m ? `/my/chat/r/${encodeURIComponent(m[2])}#m${m[1]}` : null;
}

/** The item's own page when it is one on the hub, else the item in the inbox. */
const ownPage = (item: NoticeItem) =>
	item.href.startsWith('/') && !item.href.startsWith('//') ? item.href : noticeLink(item.key);

const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);

/**
 * A linked child's notice, carried on the GUARDIAN's device (docs/GUARDIANS-PLAN.md). The key is
 * "child|<First>|<rota name>|<the child's own key>": only the first name leaves the hub, in front
 * of the same narrow words the child's own push would carry.
 */
const CHILD_KEY = /^child\|([A-Za-z'-]{1,20})\|[^|]*\|(.+)$/s;

/** The child's first name for a push, letters only; "Child" if there is none to use. */
export function childFirstName(rota: string): string {
	const first = (rota.trim().split(/\s+/)[0] ?? '').replace(/[^A-Za-z'-]/g, '').slice(0, 20);
	return first || 'Child';
}

/** Wrap a child's notice so a guardian's device can carry it (see CHILD_KEY). */
export function childItem(item: NoticeItem, childRota: string): NoticeItem {
	const key = `child|${childFirstName(childRota)}|${childRota.replace(/\|/g, '')}|${item.key}`;
	return { ...item, key };
}

const isSunday = (day: string) => new Date(`${day}T12:00:00Z`).getUTCDay() === 0;

function words(item: NoticeItem): PushMessage {
	const kid = CHILD_KEY.exec(item.key);
	if (kid) {
		const inner = words({ ...item, key: kid[2] });
		// The hub, not the child's own page: the guardian switches there. So no button either.
		return { title: `${kid[1]}: ${inner.title}`, body: inner.body, url: '/my' };
	}
	// The inbox, with this item open: that is where its answer buttons are.
	const url = noticeLink(item.key);
	switch (item.kind) {
		case 'ask':
			// "Can you cover Sound on Sun 6 Dec?" (the detail names who asked: left out).
			return {
				title: item.title,
				body: 'Yes or no, either is a help. Tap to answer.',
				url,
				action: 'Answer'
			};
		case 'confirm': {
			// The detail is the reader's own jobs: "Sound and Camera."
			const jobs = item.detail.replace(/\.$/, '');
			return {
				title: item.title,
				body: jobs ? `You're on ${jobs}. Tap to let the team know.` : 'Tap to let the team know.',
				url,
				action: 'Reply'
			};
		}
		case 'sunday':
			// About the reader's own jobs only (schedule-notices.ts never names anyone else).
			return { title: item.title, body: item.detail, url, action: 'See the change' };
		case 'shoot-reminder':
			// The shoot's own title, time and place and the reader's own times, filled in from fixed
			// tokens when the reminder is made (shoot-reminders.ts): never another person's name.
			return { title: item.title, body: item.detail, url: ownPage(item), action: 'See the shoot' };
		case 'band-seat':
			// Fixed words: the place only, never a position, a date or anyone's name (band-mail.ts).
			return {
				title: 'Your band seat is coming up',
				body: 'Tap to say if you will be there.',
				url: ownPage(item),
				action: 'Answer'
			};
		case 'band-cover': {
			// The key is "band-cover:<day>:<service>|<position>|<first>": only the day leaves the hub.
			const day = item.key.split(':')[1] ?? '';
			return {
				title: "Someone can't make a band seat",
				body: /^\d{4}-\d{2}-\d{2}$/.test(day)
					? `Can you help find cover for ${shortDay(day)}?`
					: 'Can you help find cover?',
				url: /^\d{4}-\d{2}-\d{2}$/.test(day)
					? `/my/schedule/${day}?tab=people`
					: '/my/schedule?view=weeks',
				action: 'Find cover'
			};
		}
		case 'order-change':
			// The day and how many of each change: never an item's name, a note or who leads it.
			return {
				title:
					item.priority === 'answer'
						? 'The order of service changed late'
						: 'The order of service changed',
				body: item.phone ?? 'Tap to see what changed.',
				url: ownPage(item),
				action: 'See the order'
			};
		case 'music-sent':
			// The day only: never a song, a file or who sent it.
			return {
				title: 'Music for a service you are on',
				body: item.phone ?? 'Tap to open it.',
				url: ownPage(item),
				action: 'Open the music'
			};
		case 'news-push':
			// Fixed words and the post's title: the leader wrote that title for the whole team. Never
			// who sent it or any of the post's words.
			return {
				title: 'Team news',
				body: item.title,
				url: ownPage(item),
				action: 'Read it'
			};
		case 'meeting':
			return {
				title: 'Can you make the meeting?',
				body: item.when ? `${item.when}. Tap to reply.` : 'Tap to reply.',
				url,
				action: 'Reply'
			};
		case 'checkin':
			return {
				title: 'Time for your check-in',
				body: 'It takes a minute and helps us plan the schedule.',
				url: ownPage(item),
				action: 'Check in'
			};
		case 'training':
			return {
				title: 'Tell us what you can do',
				body: 'A short form, so we only ask you for jobs that suit you.',
				url: ownPage(item),
				action: 'Fill it in'
			};
		case 'cant': {
			// The key is "cant:<day>:<person>", or "cant:<day>:#<place>:<person>" for a team added in
			// the hub, whose leaders fill it on that service: only the day leaves the hub.
			const [, day = '', who = ''] = item.key.split(':');
			return {
				title: `Someone can't make ${isSunday(day) ? 'a Sunday' : 'a service'}`,
				body: /^\d{4}-\d{2}-\d{2}$/.test(day)
					? `Can you help find cover for ${shortDay(day)}?`
					: 'Can you help find cover?',
				url: !who.startsWith('#')
					? '/admin#cover'
					: /^\d{4}-\d{2}-\d{2}$/.test(day)
						? `/my/schedule/${day}?tab=people`
						: '/my/schedule?view=weeks',
				action: 'Find cover'
			};
		}
		case 'email-failed':
			return {
				title: 'Somebody signed up and is waiting',
				body: "The email about it didn't send, so nobody has been told yet.",
				url: ownPage(item),
				action: 'See sign-ups'
			};
		case 'fault':
			return {
				title: 'A fault is stopping someone',
				body: 'Have a look when you can.',
				url: ownPage(item),
				action: 'Open faults'
			};
		case 'chat-mention':
		case 'chat-reply':
		case 'chat-room':
		case 'chat-announcement': {
			// The key is "<kind>:<message id>:<where>|<room id>": only the place (from the room's kind
			// and team, never a typed room name, `placeWords`) leaves the hub. Never who wrote it
			// or what they said.
			const where = item.key.split(':').slice(2).join(':').split('|')[0];
			const ok = /^(in|on) [A-Za-z ]{2,30}$/.test(where);
			const lead: Record<string, [string, string]> = {
				'chat-mention': ['You were mentioned', 'You were mentioned in chat'],
				'chat-reply': ['New reply', 'New reply in chat'],
				'chat-room': ['New message', 'New message in chat'],
				'chat-announcement': ['Announcement', 'Announcement in chat']
			};
			const [short, fallback] = lead[item.kind];
			return {
				title: ok ? `${short} ${where}` : fallback,
				body: 'Tap to read it.',
				url: roomPath(item.key) ?? url,
				action: 'Read',
				silent: item.kind === 'chat-room'
			};
		}
		case 'chat-dm':
			return {
				title: 'New direct message',
				body: 'Tap to read it.',
				url: roomPath(item.key) ?? url,
				action: 'Read'
			};
		default:
			// A kind with no words of its own says nothing about itself.
			return { title: 'Something in the hub needs you', body: 'Tap to see it.', url };
	}
}

/**
 * The one notification for what is new. `waiting` is everything still unread that may be
 * pushed (the new ones included): more than one folds into a count, so a notification that
 * replaces an earlier one never loses anything.
 */
export function messageFor(fresh: readonly NoticeItem[], waiting: number): PushMessage {
	const count = Math.max(waiting, fresh.length);
	if (fresh.length === 1 && count === 1) {
		const m = words(fresh[0]);
		return { ...m, title: clip(m.title, 80), body: clip(m.body, 120) };
	}
	return {
		title: `${count} things need you`,
		body: 'Have a look when you have a minute.',
		url: '/my/for-you?g=answer',
		action: 'See them',
		// A pile of ordinary room messages stays quiet; anything else in it buzzes.
		silent: fresh.every((i) => i.kind === 'chat-room')
	};
}

/** The push services browsers use. The hub posts to these and nowhere else. */
const PUSH_HOSTS = [
	/^fcm\.googleapis\.com$/,
	/^android\.googleapis\.com$/,
	// Newer Chrome hands out these (seen from Chromium 141+ on a computer).
	/^jmt\d+\.google\.com$/,
	/(^|\.)push\.services\.mozilla\.com$/,
	/(^|\.)push\.apple\.com$/,
	/(^|\.)notify\.windows\.com$/
];

export function allowedEndpoint(endpoint: unknown): endpoint is string {
	if (typeof endpoint !== 'string' || endpoint.length > 1000) return false;
	try {
		const u = new URL(endpoint);
		return (
			u.protocol === 'https:' &&
			!u.username &&
			!u.password &&
			!u.port &&
			PUSH_HOSTS.some((h) => h.test(u.hostname))
		);
	} catch {
		return false;
	}
}

export type PushMode = 'off' | 'test' | 'on';
export const isPushMode = (v: unknown): v is PushMode => v === 'off' || v === 'test' || v === 'on';
export const NOT_ON_WORDS =
	'Notifications to phones are coming. There is nothing you need to do yet.';

/**
 * "Will this wake me?", on the Settings page. `on`: alerts are switched on in the hub for this person.
 * `devices`: how many of theirs have them on. Emails are a different thing and keep no hours: a sign-in
 * code, a cover ask and a leader's own send go at once.
 */
export function nightWords({ on, devices }: { on: boolean; devices: number }): string {
	const phone = !on
		? 'The hub sends no alerts to phones yet, so it will not wake you.'
		: devices
			? `No alerts ${QUIET_WORDS}, chat included. What comes in waits for the morning.`
			: 'Alerts are off on your devices, so the hub will not wake you.';
	return `${phone} An email can still come at night. Your phone's mail app decides if it makes a sound.`;
}

/** Made-up items, one for every kind that may be pushed (the admin's "one of each" test). */
const SAMPLES: Partial<Record<ForYouKind, { key?: string; title?: string; detail?: string }>> = {
	ask: { title: 'Can you cover Sound on Sun 6 Dec?' },
	confirm: { title: 'Will you be there Sun 6 Dec?', detail: 'Sound.' },
	sunday: { title: 'Sun 6 Dec: you are now on Camera', detail: 'New on your schedule.' },
	'shoot-reminder': { title: 'Your shoot is tomorrow', detail: 'A made-up shoot, 6pm.' },
	'news-push': { title: 'A made-up news post' },
	cant: { key: 'cant:2026-12-06:test' },
	'band-cover': { key: 'band-cover:2026-12-06:test|test|test' }
};

export function sampleMessages(): { kind: ForYouKind; message: PushMessage }[] {
	return (Object.keys(KIND_META) as ForYouKind[])
		.filter((kind) => KIND_META[kind].push)
		.map((kind) => {
			const s = SAMPLES[kind] ?? {};
			const chat = kind.startsWith('chat-');
			const m = words({
				kind,
				key: s.key ?? (chat ? `${kind}:1:in a test room|test` : `${kind}:test`),
				at: '',
				title: s.title ?? 'Test',
				detail: s.detail ?? '',
				href: '/my/for-you',
				unread: true,
				priority: KIND_META[kind].priority
			});
			// There is no such room or record: open a real page instead.
			const url = chat
				? '/my/chat'
				: kind === 'email-failed'
					? '/admin/enquiries'
					: kind === 'fault'
						? '/my/gear/faults'
						: m.url;
			return { kind, message: { ...m, url, title: clip(`Test: ${m.title}`, 80) } };
		});
}
