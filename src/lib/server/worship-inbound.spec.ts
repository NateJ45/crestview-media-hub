// Resend inbound for the worship orders: signature first, the planner only, attachments fetched
// through the (fake) Resend API, each one stored through importDoc. Placeholder addresses and
// files only; nothing here touches the network.
import { beforeEach, describe, expect, it } from 'vitest';
import { memoryD1 } from './d1-sqlite.testutil';
import { SAMPLE_ORDER, docx } from './docx.testutil';
import { fromAddress, handleWorshipInbound, inboundSenders, verifySvix } from './worship-inbound';

function memoryR2() {
	const store = new Map<string, Uint8Array>();
	return {
		store,
		async put(key: string, bytes: Uint8Array) {
			store.set(key, bytes);
			return {};
		}
	} as unknown as R2Bucket & { store: Map<string, Uint8Array> };
}

const KEY_BYTES = Buffer.from('k'.repeat(32));
const SECRET = 'whsec_' + KEY_BYTES.toString('base64');
const NOW = Date.UTC(2026, 10, 18, 19);
const PLANNER = 'planner@example.com';
const EMAIL_ID = '56761188-7520-42d8-8898-ff6fc54ce618';

async function sigFor(id: string, ts: string, body: string, secret = SECRET) {
	const k = await crypto.subtle.importKey(
		'raw',
		Buffer.from(secret.replace(/^whsec_/, ''), 'base64'),
		{ name: 'HMAC', hash: 'SHA-256' },
		false,
		['sign']
	);
	const sig = await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(`${id}.${ts}.${body}`));
	return 'v1,' + Buffer.from(sig).toString('base64');
}

const event = (over: Record<string, unknown> = {}) => ({
	type: 'email.received',
	created_at: '2026-11-18T18:13:12Z',
	data: {
		email_id: EMAIL_ID,
		created_at: '2026-11-18T18:13:10Z',
		from: PLANNER,
		to: ['inbox@example.org'],
		message_id: '<abc@mail.example.com>',
		subject: 'Worship Documents for Sunday November 22',
		attachments: [],
		...over
	}
});

let db: ReturnType<typeof memoryD1>;
let r2: ReturnType<typeof memoryR2>;
beforeEach(() => {
	db = memoryD1();
	r2 = memoryR2();
});

const FILE = docx(SAMPLE_ORDER);

function fakeFetch(files: { name: string; bytes: Uint8Array; size?: number }[], listStatus = 200) {
	const calls: string[] = [];
	const f = (async (url: string) => {
		calls.push(url);
		if (url.includes('/attachments'))
			return new Response(
				JSON.stringify({
					data: files.map((x, i) => ({
						filename: x.name,
						size: x.size ?? x.bytes.length,
						download_url: `https://files.example.com/${i}`
					}))
				}),
				{ status: listStatus }
			);
		const i = Number(url.split('/').pop());
		return new Response(files[i].bytes as unknown as BodyInit);
	}) as unknown as typeof fetch;
	return { f, calls };
}

async function post(
	body: unknown,
	opts: { secret?: string; env?: object; fetcher?: typeof fetch; ts?: number } = {}
) {
	const raw = JSON.stringify(body);
	const ts = String(Math.floor((opts.ts ?? NOW) / 1000));
	const req = new Request('https://hub.test/api/worship-inbound', {
		method: 'POST',
		headers: {
			'content-type': 'application/json',
			'svix-id': 'msg_1',
			'svix-timestamp': ts,
			'svix-signature': await sigFor('msg_1', ts, raw, opts.secret)
		},
		body: raw
	});
	const env = {
		DB: db,
		MEDIA: r2,
		RESEND_INBOUND_SECRET: SECRET,
		RESEND_INBOUND_KEY: 're_test',
		WORSHIP_INBOUND_FROM: PLANNER,
		...opts.env
	};
	const res = await handleWorshipInbound(env, req, NOW, opts.fetcher);
	return { status: res.status, body: (await res.json()) as Record<string, unknown> };
}

const rows = async () =>
	(await db.prepare(`SELECT message_id, file_name FROM worship_docs`).all()).results;

describe('worship inbound', () => {
	it('helpers read the senders and the From value exactly', () => {
		expect(inboundSenders('A@x.org, b@y.org;a@x.org nope')).toEqual(['a@x.org', 'b@y.org']);
		expect(fromAddress('Pat <A@X.org>')).toBe('a@x.org');
		expect(fromAddress('"a@x.org" <other@y.org>')).toBe('other@y.org');
		expect(fromAddress('a@x.org.evil.example')).toBe('a@x.org.evil.example');
		expect(fromAddress('')).toBe('');
	});

	it('is a 404 until the secret is set', async () => {
		const r = await post(event(), { env: { RESEND_INBOUND_SECRET: undefined } });
		expect(r.status).toBe(404);
	});

	it('refuses a bad or stale signature before any write', async () => {
		const bad = await post(event(), {
			secret: 'whsec_' + Buffer.from('z'.repeat(32)).toString('base64')
		});
		expect(bad.status).toBe(401);
		const stale = await post(event(), { ts: NOW - 3_600_000 });
		expect(stale.status).toBe(401);
		expect(await rows()).toHaveLength(0);
		expect(r2.store.size).toBe(0);
	});

	it('verifySvix accepts any listed v1 signature', async () => {
		const ts = String(Math.floor(NOW / 1000));
		const good = await sigFor('m', ts, 'x');
		const h = new Headers({
			'svix-id': 'm',
			'svix-timestamp': ts,
			'svix-signature': `v1,AAAA ${good}`
		});
		expect(await verifySvix(SECRET, h, 'x', NOW)).toBe(true);
		expect(await verifySvix(SECRET, h, 'y', NOW)).toBe(false);
	});

	it('stores a planner attachment through importDoc and never the body', async () => {
		const { f, calls } = fakeFetch([{ name: 'Order of Worship.docx', bytes: FILE }]);
		const r = await post(event(), { fetcher: f });
		expect(r.status).toBe(200);
		expect(r.body).toMatchObject({ ok: true, imported: 1, failed: 0 });
		const got = await rows();
		expect(got).toEqual([{ message_id: `resend:${EMAIL_ID}`, file_name: 'Order of Worship.docx' }]);
		expect(r2.store.size).toBe(1);
		// Only the attachment list and the file: the body is never requested.
		expect(calls.every((u) => u.includes('/attachments') || u.startsWith('https://files'))).toBe(
			true
		);
		const d = await db
			.prepare(`SELECT updated_by FROM worship_docs`)
			.first<{ updated_by: string }>();
		expect(d?.updated_by).toBe('Email');
	});

	it('acknowledges and drops mail from anyone else, fetching nothing', async () => {
		const { f, calls } = fakeFetch([{ name: 'Order.docx', bytes: FILE }]);
		const r = await post(event({ from: 'someone@else.example' }), { fetcher: f });
		expect(r.body).toMatchObject({ ok: true, ignored: 'sender' });
		expect(calls).toHaveLength(0);
		expect(await rows()).toHaveLength(0);
	});

	it('drops everything when no sender is set', async () => {
		const { f } = fakeFetch([{ name: 'Order.docx', bytes: FILE }]);
		const r = await post(event(), { fetcher: f, env: { WORSHIP_INBOUND_FROM: '' } });
		expect(r.body).toMatchObject({ ignored: 'sender' });
	});

	it('skips an email that is not about worship and files that are not Word or PDF', async () => {
		const lunch = fakeFetch([{ name: 'menu.docx', bytes: FILE }]);
		const a = await post(event({ subject: 'Lunch on Friday' }), { fetcher: lunch.f });
		expect(a.body).toMatchObject({ ignored: 'not_worship' });
		const mixed = fakeFetch([
			{ name: 'photo.png', bytes: new Uint8Array([1, 2, 3]) },
			{ name: 'Order of Worship.docx', bytes: FILE }
		]);
		const b = await post(event(), { fetcher: mixed.f });
		expect(b.body).toMatchObject({ imported: 1 });
		expect(await rows()).toHaveLength(1);
	});

	it('ignores other events', async () => {
		const r = await post({ type: 'email.delivered', data: {} });
		expect(r.body).toMatchObject({ ignored: 'event' });
	});

	it('a retry of the same event leaves a stored file alone', async () => {
		const { f } = fakeFetch([{ name: 'Order of Worship.docx', bytes: FILE }]);
		await post(event(), { fetcher: f });
		await db.prepare(`UPDATE worship_docs SET status = 'archived'`).run();
		const again = await post(event(), { fetcher: f });
		expect(again.body).toMatchObject({ imported: 0, failed: 0 });
		const s = await db.prepare(`SELECT status FROM worship_docs`).first<{ status: string }>();
		expect(s?.status).toBe('archived');
	});

	it('answers 502 when the list or a download fails, so Resend retries', async () => {
		const down = fakeFetch([], 500);
		expect((await post(event(), { fetcher: down.f })).status).toBe(502);
		const broken = (async (url: string) =>
			url.includes('/attachments')
				? new Response(
						JSON.stringify({
							data: [
								{ filename: 'Order.docx', size: 10, download_url: 'https://files.example.com/0' }
							]
						})
					)
				: new Response('no', { status: 500 })) as unknown as typeof fetch;
		const r = await post(event(), { fetcher: broken });
		expect(r.status).toBe(502);
		expect(r.body).toMatchObject({ failed: 1 });
	});
});
