// Quiet hours with a fixed clock, which kinds may be pushed, what the words may say and
// which push services the hub talks to. Placeholder names only.
import { describe, expect, it } from 'vitest';
import { KIND_META, type ForYouKind, type NoticeItem } from './notices';
import {
	allowedEndpoint,
	childFirstName,
	childItem,
	churchTime,
	isQuiet,
	messageFor,
	nightWords,
	pushable,
	QUIET_WORDS,
	sampleMessages
} from './push-rules';

const at = (iso: string) => new Date(iso);

describe('quiet hours, church time (New York)', () => {
	it('reads the church clock, not the server clock', () => {
		// 02:30 UTC on Monday is 21:30 on Sunday in winter.
		expect(churchTime(at('2026-11-30T02:30:00Z'))).toEqual({
			day: '2026-11-29',
			weekday: 0,
			hour: 21
		});
	});

	it('is quiet from 9pm to 8am on weekdays', () => {
		expect(isQuiet(at('2026-12-02T01:59:00Z'))).toBe(false); // Tue 20:59
		expect(isQuiet(at('2026-12-02T02:00:00Z'))).toBe(true); // Tue 21:00
		expect(isQuiet(at('2026-12-02T08:00:00Z'))).toBe(true); // Wed 03:00
		expect(isQuiet(at('2026-12-02T12:59:00Z'))).toBe(true); // Wed 07:59
		expect(isQuiet(at('2026-12-02T13:00:00Z'))).toBe(false); // Wed 08:00
	});

	it('always allows Sunday morning around the services', () => {
		expect(isQuiet(at('2026-11-29T10:30:00Z'))).toBe(true); // Sun 05:30
		expect(isQuiet(at('2026-11-29T11:00:00Z'))).toBe(false); // Sun 06:00
		expect(isQuiet(at('2026-11-29T12:30:00Z'))).toBe(false); // Sun 07:30
		expect(isQuiet(at('2026-11-30T02:00:00Z'))).toBe(true); // Sun 21:00
	});

	it('says the same hours it keeps', () => {
		expect(QUIET_WORDS).toBe('from 9pm to 8am, or until 6am on a Sunday');
	});

	it('answers "will this wake me?" for where this person stands', () => {
		const off = nightWords({ on: false, devices: 0 });
		const nowhere = nightWords({ on: true, devices: 0 });
		const here = nightWords({ on: true, devices: 2 });
		expect(off).toContain('no alerts to phones yet');
		expect(off).toContain('will not wake you');
		expect(nowhere).toContain('off on your devices');
		expect(nowhere).toContain('will not wake you');
		expect(here).toContain(QUIET_WORDS);
		expect(here).toContain('chat included');
		// An email keeps no hours, so no answer may promise a silent night.
		for (const words of [off, nowhere, here]) expect(words).toContain('An email can still come');
	});

	it('follows summer time', () => {
		expect(isQuiet(at('2026-07-01T12:00:00Z'))).toBe(false); // Wed 08:00 EDT
		expect(isQuiet(at('2026-07-01T11:59:00Z'))).toBe(true);
	});
});

const item = (kind: ForYouKind, extra: Partial<NoticeItem> = {}): NoticeItem => ({
	kind,
	key: `${kind}:1`,
	at: '',
	title: 'A title',
	detail: 'A line',
	href: '/my',
	unread: true,
	priority: KIND_META[kind].priority,
	...extra
});

describe('what may be pushed', () => {
	it('is on only for the kinds that need the person', () => {
		const on = (Object.keys(KIND_META) as ForYouKind[]).filter((k) => KIND_META[k].push).sort();
		expect(on).toEqual(
			[
				'ask',
				'band-cover',
				'band-seat',
				'cant',
				'chat-announcement',
				'chat-dm',
				'chat-mention',
				'chat-reply',
				'chat-room',
				'checkin',
				'confirm',
				'email-failed',
				'fault',
				'meeting',
				'music-sent',
				'news-push',
				'order-change',
				'shoot-reminder',
				'sunday',
				'training'
			].sort()
		);
		// Nothing quiet ever goes.
		for (const k of Object.keys(KIND_META) as ForYouKind[])
			if (KIND_META[k].priority === 'fyi') expect(KIND_META[k].push).toBe(false);
	});

	it('drops what is read, answered or only for information', () => {
		expect(pushable(item('ask'))).toBe(true);
		expect(pushable(item('ask', { unread: false }))).toBe(false);
		expect(pushable(item('sunday'))).toBe(true);
		expect(pushable(item('meeting', { priority: 'fyi' }))).toBe(false); // answered
		expect(pushable(item('confirm', { priority: 'fyi' }))).toBe(false); // said yes
		expect(pushable(item('news'))).toBe(false);
		// Only a post sent to the team with the phone tick (news-push) may go to a phone.
		expect(pushable(item('news-push'))).toBe(true);
		expect(pushable(item('news-push', { unread: false }))).toBe(false);
		expect(pushable(item('service'))).toBe(false);
		expect(pushable(item('badge'))).toBe(false);
	});
});

describe('the words', () => {
	const NAMES = /Jordan|Sam/;

	it('keeps another person out of the title and line, and links to the item', () => {
		const m = messageFor(
			[item('ask', { title: 'Can you cover Sound on Sun, Dec 6?', detail: 'Sam asked you.' })],
			1
		);
		expect(m.title).toBe('Can you cover Sound on Sun, Dec 6?');
		expect(m.body).not.toMatch(NAMES);
		expect(m.url).toBe('/my/for-you?item=ask%3A1');
	});

	it('says only "Team news" and the post title for a news post', () => {
		const m = messageFor(
			[
				item('news-push', {
					title: 'New in-ear packs',
					detail: 'Team news from Sam',
					key: 'news-push:abc12345',
					href: '/my/news#abc12345'
				})
			],
			1
		);
		expect(m.title).toBe('Team news');
		expect(m.body).toBe('New in-ear packs');
		expect(m.url).toBe('/my/news#abc12345');
		expect(JSON.stringify(m)).not.toMatch(NAMES);
	});

	it('never repeats a name from a leader item', () => {
		const cant = messageFor(
			[item('cant', { key: 'cant:2026-12-06:Jordan', title: "Jordan can't make Sun, Dec 6" })],
			1
		);
		const fault = messageFor(
			[item('fault', { title: 'Desk is stopping someone', detail: 'Sam says it hums' })],
			1
		);
		const meeting = messageFor(
			[item('meeting', { title: 'Plan with Jordan', when: 'Fri, Dec 4' })],
			1
		);
		for (const m of [cant, fault, meeting])
			expect(`${m.title} ${m.body} ${m.url}`).not.toMatch(NAMES);
		expect(cant.body).toBe('Can you help find cover for Sun, Dec 6?');
		expect(cant.url).toBe('/admin#cover');
		expect(meeting.body).toBe('Fri, Dec 4. Tap to reply.');
	});

	it('folds several things into one', () => {
		const many = messageFor([item('ask'), item('sunday')], 2);
		expect(many.title).toBe('2 things need you');
		expect(many.url).toBe('/my/for-you?g=answer');
		// One new thing while two more still wait: the count, so nothing is lost on replace.
		expect(messageFor([item('ask')], 3).title).toBe('3 things need you');
	});
});

describe('push services', () => {
	it('talks to the browsers’ push services only', () => {
		for (const ok of [
			'https://fcm.googleapis.com/fcm/send/abc',
			'https://jmt17.google.com/fcm/send/abc',
			'https://updates.push.services.mozilla.com/wpush/v2/abc',
			'https://web.push.apple.com/abc',
			'https://wns2-par02p.notify.windows.com/w/?token=abc'
		])
			expect(allowedEndpoint(ok)).toBe(true);
		for (const bad of [
			'http://fcm.googleapis.com/fcm/send/abc',
			'https://example.com/send',
			'https://mail.google.com/x',
			'https://fcm.googleapis.com.example.com/x',
			'https://notpush.apple.com.evil.test/x',
			'https://user:pw@fcm.googleapis.com/x',
			'https://fcm.googleapis.com:8443/x',
			'https://127.0.0.1/x',
			'not a url',
			'',
			null
		])
			expect(allowedEndpoint(bad)).toBe(false);
	});
});

describe('where a tap goes, and the button', () => {
	it('opens a chat message in its room, and stays quiet only for ordinary room chat', () => {
		const m = messageFor([item('chat-room', { key: 'chat-room:42:in Media chat|team:av' })], 1);
		expect(m.url).toBe('/my/chat/r/team%3Aav#m42');
		expect(m.action).toBe('Read');
		expect(m.silent).toBe(true);
		const named = messageFor(
			[item('chat-mention', { key: 'chat-mention:42:in Media chat|team:av' })],
			1
		);
		expect(named.silent).toBeFalsy();
	});

	it('never takes a page outside the hub from an item', () => {
		for (const href of ['https://forms.example/x', '//evil.example'])
			expect(messageFor([item('checkin', { href })], 1).url).toBe('/my/for-you?item=checkin%3A1');
	});

	it('has one sample for every kind that may be pushed, naming nobody', () => {
		const samples = sampleMessages();
		expect(samples.map((s) => s.kind).sort()).toEqual(
			(Object.keys(KIND_META) as ForYouKind[]).filter((k) => KIND_META[k].push).sort()
		);
		for (const { message } of samples) {
			expect(message.title.startsWith('Test: ')).toBe(true);
			expect(message.url.startsWith('/')).toBe(true);
			expect(message.action).toBeTruthy();
		}
	});
});

describe("a linked child's notice on a guardian's device", () => {
	const kid = (kind: ForYouKind, extra: Partial<NoticeItem> = {}) =>
		childItem(item(kind, { key: `${kind}:7`, ...extra }), 'Sam L');

	it('puts the first name in front of the same narrow words', () => {
		const own = messageFor(
			[item('ask', { key: 'ask:7', title: 'Can you cover Sound on Sun 6 Dec?' })],
			1
		);
		const m = messageFor([kid('ask', { title: 'Can you cover Sound on Sun 6 Dec?' })], 1);
		expect(m.title).toBe(`Sam: ${own.title}`);
		expect(m.body).toBe(own.body);
		// The guardian switches to the child inside the hub: no link to the child's own page.
		expect(m.url).toBe('/my');
	});

	it('never carries the rota name, the key or a surname', () => {
		const m = messageFor([kid('confirm', { title: 'You are on Sound', detail: 'Arrive by 9' })], 1);
		expect(JSON.stringify(m)).not.toMatch(/Sam L|child\||Lee/);
	});

	it('folds several into the plain count, naming nobody', () => {
		const m = messageFor([kid('ask'), kid('confirm')], 2);
		expect(m.title).toBe('2 things need you');
		expect(m.body).not.toMatch(/Sam/);
	});

	it('falls back to "Child" when a name has no letters, and strips marks that are not names', () => {
		expect(childFirstName('Sam L')).toBe('Sam');
		expect(childFirstName("O'Neil Jr")).toBe("O'Neil");
		expect(childFirstName('123')).toBe('Child');
		expect(childFirstName('Sam|<b>')).toBe('Samb');
	});

	it('a child with the same first name and the same notice stays a separate item', () => {
		expect(kid('ask').key).not.toBe(childItem(item('ask', { key: 'ask:7' }), 'Sam K').key);
	});
});
