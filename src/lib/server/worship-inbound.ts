// Resend inbound mail for the worship orders (docs/REFERENCE.md "Worship documents", "Resend
// inbound"). The planner emails her files to an address on the church domain; Resend posts an
// `email.received` event here, and each Word or PDF attachment goes through `importDoc`, exactly
// like "Add a file" on /admin/worship. Nothing is written before the Svix signature checks out.
//
// Kept: the file and its Sunday, service and kind. Never the email body (the event has none and
// it is never fetched), the recipients or a phone number. The planner's address is a Worker
// secret (`WORSHIP_INBOUND_FROM`), never the repo. Mail from anyone else is acknowledged and
// dropped. Unset `RESEND_INBOUND_SECRET` = the route is a 404.
import { bodyText } from './read-capped.js';
import { orderAiFor, type AiBinding } from './worship-ai.js';
import { importDoc, toBase64, WORSHIP_LIMITS, WORSHIP_MIMES } from './worship-docs.js';

export interface InboundEnv {
	DB: D1Database;
	MEDIA: R2Bucket;
	AI?: AiBinding;
	RESEND_INBOUND_SECRET?: string;
	/** Resend key used to list and fetch the attachments; falls back to the mail key. */
	RESEND_INBOUND_KEY?: string;
	MAIL_API_KEY?: string;
	/** The planner's address(es), space or comma separated. */
	WORSHIP_INBOUND_FROM?: string;
}

const EVENT_BYTES = 64_000;
const TOLERANCE_S = 300;
const API = 'https://api.resend.com';
/** The same words the Apps Script used to tell a worship email from any other. */
const ABOUT = /worship|order of|bulletin|liturgy|blocking|service/i;

/** The sender addresses from the secret, lower case, no repeats. */
export function inboundSenders(prop: string | undefined): string[] {
	const out: string[] = [];
	for (const a of String(prop ?? '').split(/[\s,;]+/)) {
		const v = a.trim().toLowerCase();
		if (/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v) && !out.includes(v)) out.push(v);
	}
	return out;
}

/** The bare address in a From value ("Name <a@x>" or "a@x"), lower case; '' if none. Exact. */
export function fromAddress(header: unknown): string {
	const h = String(header ?? '').trim();
	const m = h.match(/<([^<>\s]+)>\s*$/);
	const v = (m ? m[1] : h).trim().toLowerCase();
	return /^[^@\s<>"]+@[^@\s<>"]+\.[^@\s<>"]+$/.test(v) ? v : '';
}

const b64bytes = (s: string): Uint8Array<ArrayBuffer> | null => {
	try {
		const bin = atob(s);
		return Uint8Array.from(bin, (c) => c.charCodeAt(0));
	} catch {
		return null;
	}
};

/** Svix's scheme (what Resend signs with): HMAC-SHA256 over `id.timestamp.body`, base64 key. */
export async function verifySvix(
	secret: string,
	headers: Headers,
	body: string,
	now: number
): Promise<boolean> {
	const id = headers.get('svix-id');
	const ts = headers.get('svix-timestamp');
	const sigs = headers.get('svix-signature');
	if (!secret || !id || !ts || !sigs) return false;
	const t = Number(ts);
	if (!Number.isFinite(t) || Math.abs(now / 1000 - t) > TOLERANCE_S) return false;
	const key = b64bytes(secret.replace(/^whsec_/, ''));
	if (!key || !key.length) return false;
	const k = await crypto.subtle.importKey('raw', key, { name: 'HMAC', hash: 'SHA-256' }, false, [
		'verify'
	]);
	const data = new TextEncoder().encode(`${id}.${ts}.${body}`);
	for (const part of sigs.split(' ')) {
		const [v, sig] = part.split(',');
		if (v !== 'v1' || !sig) continue;
		const raw = b64bytes(sig);
		if (raw && (await crypto.subtle.verify('HMAC', k, raw, data))) return true;
	}
	return false;
}

interface Att {
	filename?: unknown;
	size?: unknown;
	download_url?: unknown;
}

const wanted = (name: string, size: number) => {
	const m = /\.([a-z0-9]{1,5})$/i.exec(name);
	return !!m && !!WORSHIP_MIMES[m[1].toLowerCase()] && size > 0 && size <= WORSHIP_LIMITS.fileBytes;
};

export async function handleWorshipInbound(
	env: InboundEnv,
	request: Request,
	now = Date.now(),
	fetcher: typeof fetch = fetch
): Promise<Response> {
	const reply = (body: unknown, status = 200) =>
		new Response(JSON.stringify(body), {
			status,
			headers: { 'content-type': 'application/json', 'cache-control': 'no-store' }
		});
	if (!env.RESEND_INBOUND_SECRET) return reply({ ok: false, reason: 'off' }, 404);
	const text = await bodyText(request, EVENT_BYTES);
	if (text === null) return reply({ ok: false, reason: 'too_large' }, 413);
	if (!(await verifySvix(env.RESEND_INBOUND_SECRET, request.headers, text, now)))
		return reply({ ok: false, reason: 'bad_signature' }, 401);

	let event: { type?: unknown; data?: Record<string, unknown> };
	try {
		event = JSON.parse(text);
	} catch {
		return reply({ ok: false, reason: 'malformed' }, 400);
	}
	if (event.type !== 'email.received' || !event.data) return reply({ ok: true, ignored: 'event' });
	const d = event.data;

	// Only the planner. Anyone else is acknowledged (no retry) and dropped.
	const senders = inboundSenders(env.WORSHIP_INBOUND_FROM);
	if (!senders.includes(fromAddress(d.from))) return reply({ ok: true, ignored: 'sender' });

	const emailId = typeof d.email_id === 'string' ? d.email_id : '';
	if (!/^[\w-]{8,64}$/.test(emailId)) return reply({ ok: false, reason: 'malformed' }, 400);
	const subject = typeof d.subject === 'string' ? d.subject : '';
	const key = env.RESEND_INBOUND_KEY || env.MAIL_API_KEY;
	if (!key) return reply({ ok: false, reason: 'no_key' }, 500);

	try {
		const list = await fetcher(`${API}/emails/receiving/${emailId}/attachments`, {
			headers: { authorization: `Bearer ${key}` }
		});
		if (!list.ok) return reply({ ok: false, reason: 'list_failed' }, 502);
		const atts = ((await list.json()) as { data?: Att[] }).data ?? [];
		const files = atts
			.filter((a) => typeof a.filename === 'string' && typeof a.download_url === 'string')
			.map((a) => ({
				name: a.filename as string,
				size: Number(a.size) || 1,
				url: a.download_url as string
			}))
			// The Word copy reads best, so it comes first: the order is filled from it, not its PDF.
			.sort((a, b) => Number(/\.docx$/i.test(b.name)) - Number(/\.docx$/i.test(a.name)));
		if (!ABOUT.test(subject) && !files.some((f) => ABOUT.test(f.name)))
			return reply({ ok: true, ignored: 'not_worship' });

		const messageId = `resend:${emailId}`;
		const receivedAt =
			typeof d.created_at === 'string' && !Number.isNaN(Date.parse(d.created_at))
				? d.created_at
				: new Date(now).toISOString();
		const ai = await orderAiFor(env, env.DB, { now: new Date(now) });
		let imported = 0;
		let failed = 0;
		for (const f of files) {
			if (!wanted(f.name, f.size)) continue;
			// A retry of the same event must not undo a leader's fix: a stored file is left alone.
			const have = await env.DB.prepare(
				`SELECT 1 AS x FROM worship_docs WHERE message_id = ? AND file_name = ?`
			)
				.bind(messageId, f.name)
				.first();
			if (have) continue;
			const res = f.url.startsWith('https://') ? await fetcher(f.url) : null;
			if (!res?.ok) {
				failed++;
				continue;
			}
			const bytes = new Uint8Array(await res.arrayBuffer());
			const r = await importDoc(
				env.DB,
				env.MEDIA,
				{
					event: 'worshipDoc',
					messageId,
					receivedAt,
					subject,
					fileName: f.name,
					data: toBase64(bytes)
				},
				new Date(now),
				{ ai, by: 'Email' }
			);
			if (r.ok) imported++;
			else failed++;
		}
		// A failed fetch answers 502 so Resend tries again; stored files are skipped next time.
		return reply({ ok: failed === 0, imported, failed }, failed ? 502 : 200);
	} catch {
		return reply({ ok: false, reason: 'error' }, 502);
	}
}
