// The pure rules of push: when a phone may buzz, which items may be sent, what the words say
// and which push services the hub will talk to. No bindings. docs/REFERENCE.md "Install and push".
//
// The words: a short title and line with no other person's name, no contact details and no
// rota detail beyond the reader's own jobs. So a kind whose item mentions someone else gets
// fixed words here, never the item's.
import { kindMeta, noticeLink, type NoticeItem } from './notices.js';
import { shortDay } from './search/dates.js';

export const CHURCH_TZ = 'America/New_York';
/** Quiet from 9pm to 8am, church time. */
export const QUIET_FROM = 21;
export const QUIET_TO = 8;
/** Except Sunday morning, around the services: from 6am to 1pm nothing is held. */
export const SUNDAY_OPEN = { from: 6, to: 13 };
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
		(item.kind === 'shoot-reminder' && item.priority === 'heads')
	);
}

export interface PushMessage {
	title: string;
	body: string;
	/** A path on the hub. */
	url: string;
}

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

function words(item: NoticeItem): PushMessage {
	const kid = CHILD_KEY.exec(item.key);
	if (kid) {
		const inner = words({ ...item, key: kid[2] });
		// The hub, not the child's own page: the guardian switches there.
		return { title: `${kid[1]}: ${inner.title}`, body: inner.body, url: '/my' };
	}
	const url = noticeLink(item.key);
	switch (item.kind) {
		case 'ask':
			// "Can you cover Sound on Sun 6 Dec?" (the detail names who asked: left out).
			return { title: item.title, body: 'Open the hub to say yes or no.', url };
		case 'confirm':
		case 'sunday':
			// About the reader's own jobs only (schedule-notices.ts never names anyone else).
			return { title: item.title, body: item.detail, url };
		case 'shoot-reminder':
			// The shoot's own title, time and place and the reader's own times, filled in from fixed
			// tokens when the reminder is made (shoot-reminders.ts): never another person's name.
			return { title: item.title, body: item.detail, url };
		case 'meeting':
			return {
				title: 'A meeting needs your answer',
				body: item.when ? `${item.when}. Open the hub to reply.` : 'Open the hub to reply.',
				url
			};
		case 'checkin':
			return { title: 'Your check-in is due', body: 'A minute in the hub.', url };
		case 'training':
			return { title: 'Tell us what you can do', body: 'The training form is waiting.', url };
		case 'cant': {
			// The key is "cant:<day>:<person>": only the day leaves the hub.
			const day = item.key.split(':')[1] ?? '';
			return {
				title: "Someone can't make a Sunday",
				body: /^\d{4}-\d{2}-\d{2}$/.test(day) ? `Find cover for ${shortDay(day)}.` : 'Find cover.',
				url: '/admin#cover'
			};
		}
		case 'email-failed':
			return { title: 'An enquiry email did not send', body: 'Nobody has been told yet.', url };
		case 'fault':
			return { title: 'A fault is stopping someone', body: 'Open the fault list.', url };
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
			return { title: ok ? `${short} ${where}` : fallback, body: 'Open the hub to read it.', url };
		}
		case 'chat-dm':
			return { title: 'New direct message', body: 'Open the hub to read it.', url };
		default:
			// A kind with no words of its own says nothing about itself.
			return { title: 'Something in the hub needs you', body: 'Open it to see.', url };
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
		return { title: clip(m.title, 80), body: clip(m.body, 120), url: m.url };
	}
	return {
		title: `${count} things need you`,
		body: 'Open the hub to see them.',
		url: '/my/for-you?g=answer'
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
export const NOT_ON_WORDS = 'Notifications to phones are not switched on yet.';
