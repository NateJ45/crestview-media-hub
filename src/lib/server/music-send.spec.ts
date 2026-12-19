// "Send the music" (docs/FEATURE-RULES.md "Music files") over the real migrations with a FAKE mail
// service, and the file's own two routes. Nothing leaves the machine. Off means off: nothing is
// stored, nothing waits. On, it goes once, to exactly the people the review showed. Invented songs
// and placeholder people only.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import type { AnyRole } from '#lib/capabilities.js';
import type { Snapshot } from '#lib/rota-types.js';
import type { ServiceItem } from '#lib/service-order.js';
import { settingOf } from '#lib/email-controls.js';
import { HUB_SETTINGS_DEFAULTS } from '#lib/hub-settings.js';
import { messageFor, pushable } from '#lib/push-rules.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { seedRota } from './rota-seed.testutil';
import { ensureBandServices, setBandMember } from './band-rota';
import { putOnChoir } from './choir';
import { servicesInRange } from './db';
import { saveControl } from './email-controls';
import { forYou } from './for-you';
import { saveHubSettings } from './hub-settings';
import { fakeBucket, fakePdf } from './music-files.testutil';
import { runMusicMail } from './music-mail';
import { musicNotices } from './music-sends';
import { addMusicFile, addMusicLink, musicPlace } from './music-store';
import { runOrderMail } from './order-mail';
import { getServiceOrder } from './service-orders';
import { applyMusicAction, type MusicActionKind } from './service-page/music-actions';
import { applyOrderAction } from './service-page/order-actions';
import type { SendEnv } from './service-page/order-send-actions';

// The adapter's `cloudflare:workers` takes its env from this global once, when it first loads, so it
// is set before any import runs: something imported above may load it.
const platformEnv = vi.hoisted(() => {
	const env: Record<string, unknown> = {};
	Object.assign(globalThis, { __sveltekit_cloudflare_platform: { env } });
	return env;
});

const SUNDAY = '2026-12-06';
const TODAY = '2026-12-01';
const NOW = new Date('2026-12-01T15:00:00Z');
const after = (min: number) => new Date(NOW.getTime() + min * 60_000);
const LEAD: AnyRole[] = ['worship:lead'];
const ONE = 'o000000000001';
const ENV: SendEnv & { LINK_SECRET: string } = {
	MAIL_API_KEY: 'test-key',
	MAIL_FROM: 'Hub <hub@example.org>',
	PUBLIC_ORIGIN: 'https://hub.example',
	LINK_SECRET: 'a-test-link-secret-that-is-long-enough',
	ADMIN_EMAILS: '',
	MAIL_ORDER: 'on'
};

let db: ReturnType<typeof memoryD1>;
let store: ReturnType<typeof fakeBucket>;
const T = { date: SUNDAY, serviceId: '', service: 'Traditional' };

const song = (id: string, title: string): ServiceItem =>
	({
		id,
		section: 'Gathering',
		title,
		kind: 'song',
		who: 'Jordan',
		length: 240,
		notes: { worship: 'Last chorus twice', av: 'NOT-FOR-THE-BAND' },
		cues: { sound: 'CUE-NOT-FOR-EMAIL' },
		songId: null,
		songKey: 'G',
		setlistId: null
	}) as unknown as ServiceItem;

function fakeMail() {
	const sent: { to: string; subject: string; html: string; text: string }[] = [];
	const fetch = vi.fn(async (_u: string | URL | Request, init?: RequestInit) => {
		const b = JSON.parse(String(init?.body));
		sent.push({ to: b.to[0], subject: b.subject, html: b.html, text: b.text });
		return new Response('{"id":"fake"}', { status: 200 });
	});
	return { sent, fetch, deps: { fetch: fetch as unknown as typeof globalThis.fetch } };
}
const press = async (i: object) => {
	const row = await getServiceOrder(db, T.serviceId, T.service);
	const r = await applyOrderAction(
		db,
		LEAD,
		'Pat',
		{ version: row?.version ?? 0, ...T, ...i } as never,
		{ today: TODAY, now: NOW, person: 'Pat' }
	);
	if (!r.ok) throw new Error(r.message);
};
const act = (kind: MusicActionKind, f: object = {}, env: SendEnv = ENV, roles = LEAD, now = NOW) =>
	applyMusicAction(db, env, roles, 'Pat Example', kind, { ...T, ...f }, { today: TODAY, now });
async function review(env: SendEnv = ENV) {
	const r = await act('review', {}, env);
	if (!r.ok || !r.review) throw new Error('no review');
	return r.review;
}
/** What the sheet posts: the people switched on when it opens (everyone but "the rest of the team"). */
async function send(over: object = {}, env: SendEnv = ENV, now = NOW) {
	const r = await review(env);
	const people = r.people.filter((p) => p.reachable && p.group !== 'team').map((p) => p.key);
	const out = await act(
		'send',
		{
			people: JSON.stringify(people),
			count: String(people.length),
			sig: r.sig,
			note: 'Thank you',
			...over
		},
		env,
		LEAD,
		now
	);
	return { out, people };
}
const rows = () =>
	(db.raw.prepare('SELECT COUNT(*) AS n FROM music_sends').get() as { n: number }).n;
const switchOn = (on = true) => saveControl(db, 'music', { enabled: on, day: 0, hour: 9 }, NOW);

beforeEach(async () => {
	db = memoryD1();
	store = fakeBucket();
	await seedRota(db, structuredClone(fixture) as Snapshot);
	T.serviceId = (await servicesInRange(db, SUNDAY, SUNDAY))[0].id;
	await saveHubSettings(db, { ...HUB_SETTINGS_DEFAULTS, bandRota: true }, 'test', 'Pat');
	for (const rota of ['Riley', 'Taylor'])
		await setBandMember(db, { rota, on: true, expected: false, by: 'Pat' });
	await ensureBandServices(db, SUNDAY, SUNDAY, 'Pat');
	for (const person of ['Morgan', 'Taylor']) await putOnChoir(db, { person, salt: 's', by: 'Pat' });
	await press({ kind: 'start', source: 'usual' });
	await press({ kind: 'save', items: [song(ONE, 'Song One')] });
	await press({ kind: 'share' });
	const p = (await musicPlace(db, { ...T, itemId: ONE }))!;
	await addMusicFile(
		db,
		store.bucket,
		p,
		{ label: 'chart', part: '', songKey: 'G', bytes: fakePdf(), name: 'one.pdf' },
		'Pat'
	);
	await addMusicLink(
		db,
		p,
		{ label: 'recording', part: 'Alto', songKey: '', url: 'https://example.com/one' },
		'Pat'
	);
});

describe('while it is not switched on', () => {
	it('needs MAIL_ORDER exactly on and its own switch, says so, and stores nothing', async () => {
		for (const [env, hub, off] of [
			[ENV, false, 'switch'],
			[{ ...ENV, MAIL_ORDER: undefined }, true, 'switch'],
			[{ ...ENV, MAIL_ORDER: 'yes' }, true, 'switch'],
			[{ ...ENV, MAIL_API_KEY: undefined }, true, 'sender']
		] as const) {
			await switchOn(hub);
			expect(await review(env)).toMatchObject({ on: false, off });
			const { out } = await send({}, env);
			expect(out).toMatchObject({ ok: false, status: 409 });
			if (!out.ok) expect(out.message).toContain('nothing was sent');
		}
		expect(rows()).toBe(0);
		// Switched on later, nothing is waiting.
		await switchOn();
		const mail = fakeMail();
		expect(await runMusicMail(db, ENV, NOW, mail.deps)).toBe(0);
		expect(mail.fetch).not.toHaveBeenCalled();
	});

	it("is off until someone turns it on, and the order's switch does not turn it on", async () => {
		await saveControl(db, 'order', { enabled: true, day: 0, hour: 9 }, NOW);
		expect((await review()).on).toBe(false);
		await saveControl(db, 'order', { enabled: false, day: 0, hour: 9 }, NOW);
		await switchOn();
		expect((await review()).on).toBe(true);
		expect(settingOf('order')).toBeTruthy();
	});
});

describe('switched on', () => {
	beforeEach(() => switchOn());

	it('shows who gets it and what it says, never an address, the booth notes or a file', async () => {
		const r = await review();
		const groups = Object.fromEntries(r.people.map((p) => [p.key, p.group]));
		expect(groups.Morgan).toBe('choir');
		expect(new Set(r.people.map((p) => p.key)).size).toBe(r.people.length);
		expect(r.wait).toBe('');
		expect(r.songs).toMatchObject([
			{
				title: 'Song One',
				key: 'G',
				note: 'Last chorus twice',
				files: [{ words: 'Chord chart, key of G' }, { url: 'https://example.com/one' }]
			}
		]);
		expect(r.preview.html).toContain('/music-file/');
		expect(r.preview.html).toContain('https://example.com/one');
		const all = JSON.stringify(r);
		for (const not of ['@example.com', 'CUE-NOT-FOR-EMAIL', 'NOT-FOR-THE-BAND', 'r2_key', 'music/'])
			expect(all).not.toContain(not);
		expect(rows()).toBe(0);
	});

	it('goes once, to exactly the people chosen, with an alert', async () => {
		const { out, people } = await send();
		expect(out).toMatchObject({ ok: true });
		expect(people).toEqual(expect.arrayContaining(['Morgan', 'Taylor']));
		// Not on this service: not offered at all unless the files would open for them, then switched off.
		expect((await review()).people.find((p) => p.key === 'Riley')).toBeUndefined();
		db.raw
			.prepare(
				`INSERT INTO team_members (kind, subject, team, level, granted_at, granted_by) VALUES ('rota', 'riley', 'worship', 'member', '2026-11-01', 'x')`
			)
			.run();
		expect((await review()).people.find((p) => p.key === 'Riley')).toMatchObject({ group: 'team' });
		expect(people).not.toContain('Riley');
		expect(await musicNotices(db, 'Morgan', TODAY)).toEqual([]);
		const mail = fakeMail();
		expect(await runMusicMail(db, ENV, after(5), mail.deps)).toBe(people.length);
		expect(new Set(mail.sent.map((m) => m.to)).size).toBe(people.length);
		expect(mail.sent[0].subject).toMatch(/^Music: /);
		expect(mail.sent[0].text).toContain('/music-file/');
		expect(mail.sent[0].text).toContain('Thank you');
		// The alert, for them only.
		const [n] = await musicNotices(db, 'Morgan', TODAY);
		expect(n).toMatchObject({ date: SUNDAY, songs: ['Song One'], files: 2 });
		expect(await musicNotices(db, 'Lee', TODAY)).toEqual([]);
		expect(await musicNotices(db, 'Morgan', '2026-12-07')).toEqual([]);
		const { items } = await forYou(db, {
			rota: 'Morgan',
			key: 'Morgan',
			roles: ['volunteer'],
			today: TODAY,
			now: after(6).toISOString()
		});
		const alert = items.find((i) => i.kind === 'music-sent')!;
		expect(alert.href).toContain(`/my/schedule/${SUNDAY}`);
		expect(pushable(alert as never)).toBe(true);
		expect(JSON.stringify(messageFor([alert], 1))).not.toContain('Song One');
		// Never twice: another pull, or the same music pressed again.
		expect(await runMusicMail(db, ENV, after(10), mail.deps)).toBe(0);
		expect((await send()).out).toMatchObject({ ok: false, status: 409 });
		expect(rows()).toBe(1);
		// The order's own email had nothing to do with it.
		expect(await runOrderMail(db, ENV, after(10), mail.deps)).toBe(0);
	});

	it('can be cancelled until the pull starts it', async () => {
		const { out } = await send();
		if (!out.ok) throw new Error(out.message);
		expect(await act('cancel', { id: out.sendId })).toMatchObject({ ok: true });
		const mail = fakeMail();
		expect(await runMusicMail(db, ENV, after(5), mail.deps)).toBe(0);
		expect((await send()).out).toMatchObject({ ok: true });
		await runMusicMail(db, ENV, after(5), mail.deps);
		const id = (
			db.raw.prepare('SELECT id FROM music_sends WHERE done_at IS NOT NULL').get() as {
				id: string;
			}
		).id;
		expect(await act('cancel', { id })).toMatchObject({ ok: false });
	});

	it('is stopped, never sent late, when the music changed, time passed or it was switched off', async () => {
		const mail = fakeMail();
		const stopped = () =>
			db.raw
				.prepare('SELECT stop_reason AS r FROM music_sends ORDER BY at')
				.all()
				.map((x) => (x as { r: string }).r);
		await send();
		const p = (await musicPlace(db, { ...T, itemId: ONE }))!;
		await addMusicLink(
			db,
			p,
			{ label: 'lyrics', part: '', songKey: '', url: 'https://example.com/w' },
			'Pat'
		);
		await runMusicMail(db, ENV, after(5), mail.deps);
		expect(stopped()).toEqual(['changed']);
		await send({}, ENV, after(6));
		await runMusicMail(db, ENV, after(60), mail.deps);
		expect(stopped()).toEqual(['changed', 'late']);
		await send({}, ENV, after(61));
		await switchOn(false);
		await runMusicMail(db, ENV, after(65), mail.deps);
		expect(stopped()).toEqual(['changed', 'late', 'switched-off']);
		expect(mail.fetch).not.toHaveBeenCalled();
	});

	it('refuses a list or music the leader did not see, and anyone who may not send', async () => {
		expect((await send({ sig: 'old' })).out).toMatchObject({ ok: false, status: 409 });
		expect((await send({ count: '99' })).out).toMatchObject({ ok: false, status: 409 });
		expect((await send({ people: JSON.stringify(['Nobody Here']), count: '1' })).out).toMatchObject(
			{ ok: false }
		);
		for (const roles of [['volunteer'], ['worship:member'], ['pastor']] as AnyRole[][])
			for (const kind of ['review', 'send', 'cancel'] as const)
				expect(await act(kind, {}, ENV, roles)).toMatchObject({ ok: false, status: 404 });
		expect(rows()).toBe(0);
	});

	it('does not go while the order is off the page', async () => {
		await press({ kind: 'unshare' });
		expect((await review()).wait).toContain('Show the order');
		expect((await send()).out).toMatchObject({ ok: false, status: 409 });
		expect(rows()).toBe(0);
	});

	it('in test mode goes to the test address only, and alerts nobody', async () => {
		const env = { ...ENV, MAIL_TEST_TO: 'tester@example.org' };
		const { out, people } = await send({}, env);
		expect(out).toMatchObject({ ok: true });
		const mail = fakeMail();
		expect(await runMusicMail(db, env, after(5), mail.deps)).toBe(people.length);
		expect(new Set(mail.sent.map((m) => m.to))).toEqual(new Set(['tester@example.org']));
		expect(await musicNotices(db, 'Morgan', TODAY)).toEqual([]);
	});
});

describe('the file routes', () => {
	const locals = (roles: AnyRole[], rota = 'Sam') => ({
		user: { id: 'u1', name: rota, email: 'nobody@example.org' },
		role: roles[0] ?? null,
		roles,
		rota,
		actor: null
	});
	const url = (id: string) => new URL(`https://hub.example/music-file/${id}`);
	const thrown = async (p: Promise<Response> | Response) => {
		try {
			return (await p) as Response | { status: number; location?: string };
		} catch (e) {
			return e as { status: number; location?: string };
		}
	};
	const id = () =>
		(db.raw.prepare("SELECT id FROM music_files WHERE r2_key != ''").get() as { id: string }).id;
	const open = async (l: object, file = id()) => {
		const { GET } = await import('../../routes/music-file/[id]/+server');
		return thrown(
			GET({
				locals: l,
				url: url(file),
				params: { id: file },
				request: new Request(url(file))
			} as never)
		);
	};
	beforeEach(() => Object.assign(platformEnv, { DB: db, MEDIA: store.bucket }));

	it('sends a signed-out person to sign in, and tells one with no reason only that nothing is here', async () => {
		const out = await open({ user: null, role: null, roles: [], rota: null, actor: null });
		expect(out.status).toBe(303);
		expect((out as { location: string }).location).toBe(
			`/sign-in?next=${encodeURIComponent(`/music-file/${id()}`)}`
		);
		expect(await open(locals(['volunteer']))).toMatchObject({ status: 404 });
		expect(await open(locals(['volunteer']), 'not-there')).toMatchObject({ status: 404 });
		const ok = (await open(locals(['worship:member']))) as Response;
		expect(ok.status).toBe(200);
		expect(ok.headers.get('cache-control')).toBe('private, no-cache');
	});

	it('takes a file from a leader only', async () => {
		const { POST } = await import('../../routes/music-file/+server');
		const post = (l: object, meta: object) =>
			thrown(
				POST({
					locals: l,
					url: url(''),
					request: new Request(url(''), {
						method: 'POST',
						headers: {
							'content-type': 'application/octet-stream',
							'x-music': encodeURIComponent(JSON.stringify(meta))
						},
						body: fakePdf() as unknown as BodyInit
					})
				} as never)
			);
		const soon = (await servicesInRange(db, '2027-01-01', '2027-12-31'))[0];
		const meta = {
			date: soon ? soon.date.slice(0, 10) : SUNDAY,
			serviceId: soon?.id ?? T.serviceId,
			service: 'Traditional',
			itemId: '',
			label: 'chart',
			part: '',
			songKey: '',
			name: 'whole.pdf'
		};
		const n = store.files.size;
		expect((await post(locals(['volunteer']), meta)).status).toBe(403);
		expect((await post(locals(LEAD), { ...meta, label: 'nonsense' })).status).toBe(400);
		expect((await post(locals(LEAD), { ...meta, serviceId: 'x' })).status).toBe(404);
		expect((await post(locals(LEAD), { ...meta, date: '2020-01-05' })).status).toBe(404);
		expect(store.files.size).toBe(n);
	});
});
