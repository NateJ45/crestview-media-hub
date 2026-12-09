// The hub's mail sender and the two emails it can take over (docs/REFERENCE.md "Hub mail"):
// off by default with no request made, the API transport winning over the script relay, test
// mode, the relay's refusals, nothing logged, enquiries routed by team, and every way the hub
// cannot send falling back to the script. Fake fetch and fake Sheet only; placeholder addresses.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { memoryD1 } from './d1-sqlite.testutil';
import { saveEnquiry, listEnquiries, type EnquiryJob } from './enquiries';
import { notifyCoordinators } from './enquiry-notify';
import { enquiryMail, enquiryRecipients, rosterFirstName, signInMail } from './hub-mail';
import {
	MAIL_API_URL,
	hubSends,
	isFromAddress,
	mailTransport,
	sendMail,
	type MailEnv
} from './mail';
import type { Action, ActionResult } from '../rota-types';

const SHEET = { SHEET_SECRET: 'a'.repeat(64), SHEET_URL: 'https://script.example.org/exec' };
const API: MailEnv = {
	...SHEET,
	MAIL_API_KEY: 'test-key-not-real',
	MAIL_FROM: 'Crestview Media <media@example.org>'
};
const mail = { to: 'pat@example.org', subject: 'Hello', text: 'Words', html: '<p>Words</p>' };

let errors: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
	errors = vi.spyOn(console, 'error').mockImplementation(() => {});
	vi.spyOn(console, 'warn').mockImplementation(() => {});
});

const okFetch = () =>
	vi.fn(async (_url: RequestInfo | URL, _init?: RequestInit) => new Response('{"id":"x"}'));
const sheetCalls = () => {
	const calls: Action[] = [];
	const call = async (_env: unknown, action: Action): Promise<ActionResult> => {
		calls.push(action);
		return { ok: true, version: 't' };
	};
	return { calls, call };
};

describe('mailTransport and switches', () => {
	it('is off with nothing set, and makes no request', async () => {
		const fetch = okFetch();
		const { calls, call } = sheetCalls();
		expect(mailTransport(SHEET)).toBeNull();
		expect(await sendMail(SHEET, mail, { fetch, call })).toEqual({ ok: false, reason: 'off' });
		expect(fetch).not.toHaveBeenCalled();
		expect(calls).toEqual([]);
	});

	it('needs both the key and a proper From for the API', () => {
		expect(mailTransport({ ...SHEET, MAIL_API_KEY: 'k' })).toBeNull();
		expect(mailTransport({ ...SHEET, MAIL_API_KEY: 'k', MAIL_FROM: 'not an address' })).toBeNull();
		expect(mailTransport(API)).toBe('api');
		expect(isFromAddress('media@example.org')).toBe(true);
		expect(isFromAddress('Bad <name> <a@example.org>')).toBe(false);
	});

	it('uses the relay only when MAIL_RELAY is exactly on and a Sheet is connected; the API wins', () => {
		expect(mailTransport({ ...SHEET, MAIL_RELAY: 'yes' })).toBeNull();
		expect(mailTransport({ ...SHEET, MAIL_RELAY: 'on' })).toBe('relay');
		expect(mailTransport({ SHEET_SECRET: 'x', MAIL_RELAY: 'on' })).toBeNull();
		expect(mailTransport({ ...API, MAIL_RELAY: 'on' })).toBe('api');
	});

	it('a test address that is not one valid address turns the hub sender off', () => {
		expect(mailTransport({ ...API, MAIL_TEST_TO: 'a@example.org, b@example.org' })).toBeNull();
	});

	it('each email has its own switch, and needs a sender too', () => {
		expect(hubSends({ ...API, MAIL_SIGNIN: 'on' }, 'signin')).toBe(true);
		expect(hubSends({ ...API, MAIL_SIGNIN: 'on' }, 'enquiry')).toBe(false);
		expect(hubSends({ ...SHEET, MAIL_ENQUIRY: 'on' }, 'enquiry')).toBe(false);
		expect(hubSends({ ...API, MAIL_ENQUIRY: 'On' }, 'enquiry')).toBe(false);
	});
});

describe('reply-to', () => {
	const body = (f: ReturnType<typeof okFetch>) =>
		JSON.parse((f.mock.calls[0][1] as RequestInit).body as string);
	it('sets reply_to from MAIL_REPLY_TO, but not on sign-in', async () => {
		const env = { ...API, MAIL_REPLY_TO: 'lead@example.org' };
		const a = okFetch();
		await sendMail(env, { ...mail, tag: 'week' }, { fetch: a });
		expect(body(a).reply_to).toEqual(['lead@example.org']);
		const b = okFetch();
		await sendMail(env, { ...mail, tag: 'sign-in' }, { fetch: b });
		expect(body(b).reply_to).toBeUndefined();
	});
	it('sends none when it is unset or not a bare address', async () => {
		for (const MAIL_REPLY_TO of [undefined, '', 'Lead <lead@example.org>', 'not an address']) {
			const f = okFetch();
			await sendMail({ ...API, MAIL_REPLY_TO }, mail, { fetch: f });
			expect(body(f).reply_to).toBeUndefined();
		}
	});
});

describe('sendMail', () => {
	it('posts one email to the API in Resend shape and logs nothing about it', async () => {
		const fetch = okFetch();
		expect(await sendMail(API, mail, { fetch })).toEqual({ ok: true, via: 'api', test: false });
		const [url, init] = fetch.mock.calls[0];
		expect(url).toBe(MAIL_API_URL);
		expect((init!.headers as Record<string, string>).authorization).toBe(
			'Bearer test-key-not-real'
		);
		expect(JSON.parse(init!.body as string)).toEqual({
			from: 'Crestview Media <media@example.org>',
			to: ['pat@example.org'],
			subject: 'Hello',
			text: 'Words',
			html: '<p>Words</p>',
			// A fresh id each send, so Gmail never threads two sign-in codes together.
			headers: { 'X-Entity-Ref-ID': expect.stringMatching(/^[0-9a-f-]{36}$/) }
		});
	});

	it('sends the stop link as List-Unsubscribe and a calendar file as an attachment', async () => {
		const fetch = vi.fn(async () => new Response('{}', { status: 200 }));
		await sendMail(
			API,
			{
				...mail,
				unsubscribe: 'https://hub.example.org/go/stop/tok',
				attachments: [
					{ filename: 'sunday.ics', contentType: 'text/calendar', content: 'BEGIN:VCALENDAR' }
				]
			},
			{ fetch }
		);
		const call = fetch.mock.calls[0] as unknown as [string, RequestInit];
		const body = JSON.parse(call[1].body as string);
		expect(body.headers['List-Unsubscribe']).toBe('<https://hub.example.org/go/stop/tok>');
		// No one-click header: SvelteKit refuses the cross-site POST it would send.
		expect(body.headers['List-Unsubscribe-Post']).toBeUndefined();
		expect(body.attachments).toEqual([
			{ filename: 'sunday.ics', content: btoa('BEGIN:VCALENDAR'), content_type: 'text/calendar' }
		]);
	});

	it('sends one-click (RFC 8058) only with a oneClick address, which then leads List-Unsubscribe', async () => {
		const fetch = vi.fn(async () => new Response('{}', { status: 200 }));
		await sendMail(
			API,
			{
				...mail,
				unsubscribe: 'https://hub.example.org/go/stop/tok',
				oneClick: 'https://hub.example.org/email/unsubscribe/tok'
			},
			{ fetch }
		);
		const call = fetch.mock.calls[0] as unknown as [string, RequestInit];
		const body = JSON.parse(call[1].body as string);
		expect(body.headers['List-Unsubscribe']).toBe(
			'<https://hub.example.org/email/unsubscribe/tok>'
		);
		expect(body.headers['List-Unsubscribe-Post']).toBe('List-Unsubscribe=One-Click');
		expect(
			await sendMail(API, { ...mail, oneClick: 'http://hub.example.org/x' }, { fetch })
		).toEqual({ ok: false, reason: 'invalid' });
	});

	it('refuses a stop link that is not https and an attachment with a path in its name', async () => {
		const fetch = vi.fn(async () => new Response('{}', { status: 200 }));
		expect(await sendMail(API, { ...mail, unsubscribe: 'javascript:alert(1)' }, { fetch })).toEqual(
			{ ok: false, reason: 'invalid' }
		);
		expect(
			await sendMail(
				API,
				{
					...mail,
					attachments: [{ filename: '../x.ics', contentType: 'text/calendar', content: 'x' }]
				},
				{ fetch }
			)
		).toEqual({ ok: false, reason: 'invalid' });
		expect(fetch).not.toHaveBeenCalled();
	});

	it('reads API refusals as not sent, never throws, never logs who or the key', async () => {
		for (const [status, reason] of [
			[429, 'limited'],
			[422, 'refused'],
			[503, 'unreachable']
		] as const) {
			const fetch = vi.fn(async () => new Response('{}', { status }));
			expect(await sendMail(API, mail, { fetch })).toEqual({ ok: false, reason });
		}
		const boom = vi.fn(async () => {
			throw new TypeError('network');
		});
		expect(await sendMail(API, mail, { fetch: boom })).toEqual({
			ok: false,
			reason: 'unreachable'
		});
		const logged = errors.mock.calls.flat().join(' ');
		expect(logged).not.toContain('pat@example.org');
		expect(logged).not.toContain('test-key-not-real');
		expect(logged).not.toContain('Words');
	});

	it('refuses a mail that does not fit before any request', async () => {
		const fetch = okFetch();
		for (const bad of [
			{ ...mail, to: 'a@example.org, b@example.org' },
			{ ...mail, subject: 'two\nlines' },
			{ ...mail, subject: 'x'.repeat(151) },
			{ ...mail, text: '' }
		])
			expect(await sendMail(API, bad, { fetch })).toEqual({ ok: false, reason: 'invalid' });
		expect(fetch).not.toHaveBeenCalled();
	});

	it('test mode sends to the test address only, tagged, naming who it was for', async () => {
		const fetch = okFetch();
		const res = await sendMail({ ...API, MAIL_TEST_TO: 'nathan@example.org' }, mail, { fetch });
		expect(res).toEqual({ ok: true, via: 'api', test: true });
		const call = fetch.mock.calls[0] as unknown as [string, RequestInit];
		const body = JSON.parse(call[1].body as string);
		expect(body.to).toEqual(['nathan@example.org']);
		expect(body.subject).toBe('[TEST] Hello');
		expect(body.text).toContain('would have gone to pat@example.org');
	});

	it('a subject already tagged gets exactly one [TEST]', async () => {
		const fetch = okFetch();
		await sendMail(
			{ ...API, MAIL_TEST_TO: 'nathan@example.org' },
			{ ...mail, subject: '[TEST] Hello' },
			{ fetch }
		);
		const call = fetch.mock.calls[0] as unknown as [string, RequestInit];
		expect(JSON.parse(call[1].body as string).subject).toBe('[TEST] Hello');
	});

	it('the relay sends sendTeamMail and reads its refusals as not sent', async () => {
		const relay: MailEnv = { ...SHEET, MAIL_RELAY: 'on' };
		const { calls, call } = sheetCalls();
		expect(await sendMail(relay, mail, { call })).toEqual({ ok: true, via: 'relay', test: false });
		expect(calls[0]).toEqual({ action: 'sendTeamMail', by: 'app', ...mail });
		for (const [reason, mine] of [
			['limited', 'limited'],
			['locked', 'limited'],
			['forbidden', 'refused'],
			['invalid', 'refused'],
			['error', 'refused']
		] as const) {
			const refuse = async (): Promise<ActionResult> => ({ ok: false, reason });
			expect(await sendMail(relay, mail, { call: refuse })).toEqual({ ok: false, reason: mine });
		}
	});
});

describe('the emails', () => {
	it('the sign-in email carries the link and the code; a child one says who is signing in', () => {
		const m = signInMail({
			to: 'pat@example.org',
			url: 'https://hub.example.org/x?token=t',
			code: '123456',
			linkSeconds: 1200,
			codeSeconds: 600
		});
		expect(m.text).toContain('https://hub.example.org/x?token=t');
		expect(m.text).toContain('123456');
		expect(m.html).toContain('href="https://hub.example.org/x?token=t"');
		const child = signInMail({
			to: 'guardian@example.org',
			url: 'https://hub.example.org/y',
			code: '654321',
			child: 'Sam',
			linkSeconds: 1200,
			codeSeconds: 600
		});
		expect(child.subject).toBe('Sam is signing in to the Crestview Media hub');
	});

	it('greets a Roster reader by first name, escaped, and only when given a name', async () => {
		const base = {
			to: 'pat@example.org',
			url: 'https://hub.example.org/x',
			code: '123456',
			linkSeconds: 1200,
			codeSeconds: 600
		};
		expect(signInMail({ ...base, name: 'Sam' }).text).toContain('Hello Sam,');
		expect(signInMail(base).text).not.toContain('Hello');
		expect(signInMail({ ...base, name: 'S<b>m' }).html).not.toContain('S<b>m');
		const db = memoryD1();
		db.raw
			.prepare(`INSERT INTO people (rota, sort, status, email) VALUES (?, 1, 'On rota', ?)`)
			.run('Sam Example', 'Sam@Example.org');
		expect(await rosterFirstName(db, ' sam@example.org ')).toBe('Sam');
		expect(await rosterFirstName(db, 'nobody@example.org')).toBe('');
	});

	it('escapes what the visitor typed in the enquiry email', () => {
		const m = enquiryMail(
			{
				id: 1,
				createdAt: '2026-12-06T10:00:00Z',
				name: 'Sam <b>',
				contact: 'sam@example.org',
				job: 'photo',
				jobs: ['photo'],
				sunday: null,
				question: '<script>x</script>'
			},
			'lead@example.org',
			'https://hub.example.org'
		);
		expect(m.html).not.toContain('<script>');
		expect(m.html).toContain('&lt;script&gt;');
		expect(m.text).toContain('Creative team');
		expect(m.text).toContain('https://hub.example.org/admin/enquiries');
	});
});

describe('enquiries by team', () => {
	let db: ReturnType<typeof memoryD1>;
	const NOW = new Date('2026-12-06T15:00:00Z');
	beforeEach(() => {
		db = memoryD1();
		const person = db.raw.prepare(
			`INSERT INTO people (rota, email, status, sort) VALUES (?, ?, 'On rota', ?)`
		);
		person.run('Pat', 'pat@example.org', 1);
		person.run('Jordan', 'jordan@example.org', 2);
		person.run('Alex', 'alex@example.org', 3);
		person.run('Casey', '', 4);
		db.raw.prepare(`INSERT INTO meta (key, value) VALUES ('setup', ?)`).run(
			JSON.stringify({
				services: [],
				swapDate: null,
				coordinators: 'Pat and Jordan',
				specials: []
			})
		);
		const member = db.raw.prepare(
			`INSERT INTO team_members (subject, kind, team, level, granted_by, granted_at, revoked_at)
			 VALUES (?, ?, 'creative', ?, 'test', '2026-12-01', ?)`
		);
		// Alex leads Creative (an admin or the Media head would be stored the same way).
		member.run('alex', 'rota', 'lead', null);
		member.run('lee@example.org', 'email', 'lead', null);
		member.run('casey', 'rota', 'member', null);
		member.run('old@example.org', 'email', 'lead', '2026-12-02');
	});

	const enquiry = async (jobs: EnquiryJob[], contact = 'sam@example.org') =>
		(await saveEnquiry(db, { name: 'Sam', contact, job: jobs[0], jobs }, 'h1', NOW)).saved!;

	it('an AV job goes to the AV leads, Photo to the Creative leads, Not sure yet to both', async () => {
		expect((await enquiryRecipients(db, await enquiry(['sound']))).sort()).toEqual([
			'jordan@example.org',
			'pat@example.org'
		]);
		expect((await enquiryRecipients(db, await enquiry(['photo'], 'a@example.org'))).sort()).toEqual(
			['alex@example.org', 'lee@example.org']
		);
		expect((await enquiryRecipients(db, await enquiry(['any'], 'b@example.org'))).sort()).toEqual([
			'alex@example.org',
			'jordan@example.org',
			'lee@example.org',
			'pat@example.org'
		]);
	});

	it('with the switch off, the script sends it exactly as before', async () => {
		const saved = await enquiry(['photo']);
		const fetch = okFetch();
		const { calls, call } = sheetCalls();
		expect(await notifyCoordinators(db, API, saved, call, NOW, fetch)).toBe('sent');
		expect(fetch).not.toHaveBeenCalled();
		expect(calls.map((c) => c.action)).toEqual(['notifyEnquiry']);
	});

	it('with the switch on, the hub emails each lead of the picked team and not the script', async () => {
		const saved = await enquiry(['video']);
		const fetch = okFetch();
		const { calls, call } = sheetCalls();
		const env = { ...API, MAIL_ENQUIRY: 'on', PUBLIC_ORIGIN: 'https://hub.example.org' };
		expect(await notifyCoordinators(db, env, saved, call, NOW, fetch)).toBe('sent');
		const to = fetch.mock.calls.map((c) => JSON.parse(c[1]!.body as string).to[0]).sort();
		expect(to).toEqual(['alex@example.org', 'lee@example.org']);
		expect(calls).toEqual([]);
		expect((await listEnquiries(db))[0].notify).toBe('sent');
	});

	it('switch on with no sender, or the sender failing, falls back to the script', async () => {
		const { calls, call } = sheetCalls();
		const saved = await enquiry(['photo']);
		expect(
			await notifyCoordinators(db, { ...SHEET, MAIL_ENQUIRY: 'on' }, saved, call, NOW, okFetch())
		).toBe('sent');
		const failing = vi.fn(async () => new Response('{}', { status: 500 }));
		const again = await enquiry(['photo'], 'c@example.org');
		expect(
			await notifyCoordinators(db, { ...API, MAIL_ENQUIRY: 'on' }, again, call, NOW, failing)
		).toBe('sent');
		expect(calls.map((c) => c.action)).toEqual(['notifyEnquiry', 'notifyEnquiry']);
	});

	it('no lead address for the picked team falls back to the script', async () => {
		db.raw.prepare(`UPDATE team_members SET revoked_at = '2026-12-03' WHERE level = 'lead'`).run();
		const { calls, call } = sheetCalls();
		const fetch = okFetch();
		const saved = await enquiry(['photo']);
		await notifyCoordinators(db, { ...API, MAIL_ENQUIRY: 'on' }, saved, call, NOW, fetch);
		expect(fetch).not.toHaveBeenCalled();
		expect(calls.map((c) => c.action)).toEqual(['notifyEnquiry']);
	});
});

describe('test mode and sign-in', () => {
	it('never redirects the sign-in email', async () => {
		const to: string[] = [];
		const send = async (_u: unknown, init?: RequestInit) => {
			to.push(JSON.parse(init!.body as string).to[0]);
			return new Response('{}');
		};
		const env = {
			MAIL_API_KEY: 'test-key-not-real',
			MAIL_FROM: 'media@example.org',
			MAIL_TEST_TO: 'tester@example.org',
			SHEET_SECRET: ''
		};
		const mail = { to: 'sam@example.org', subject: 's', text: 't', html: '<p>t</p>' };
		for (const tag of ['sign-in', 'week'])
			await sendMail(env, { ...mail, tag }, { fetch: send as typeof fetch });
		expect(to).toEqual(['sam@example.org', 'tester@example.org']);
	});
});
