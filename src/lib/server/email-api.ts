// POST /api/emails: the Sheet's script asks the hub for the short emails, built with the
// coordinators' words, the person's one-tap links and the pinned Team news
// (docs/sheet-contract.md, "Emails"). Signed like /api/hook and /api/links. DORMANT: the only
// caller is the script's preview functions, which send to the test address alone. The hub
// never sends anything; it records one counts-only row in email_sends per call (after the
// signature checks out), which /admin/emails/history lists.
import { getService, todayIso } from './db.js';
import { buildEmailFor } from './email-preview-data.js';
import { KINDS, linksFor, onTeamWithoutJob, type GoEnv, type GoKind } from './go-links.js';
import { verify, type SheetEnv } from './sheet.js';
import { emailCopyFor } from './email-preview-data.js';
import { isEmailKind, type EmailKind } from '#lib/email-templates.js';
import { jobsOf } from '#lib/team.js';

export const MAX_EMAILS = 100;
const MAX_BODY = 60_000;

export type EmailsEnv = GoEnv & SheetEnv & { DB: D1Database };

export type EmailAnswer =
	| { person: string; service: string; subject: string; html: string; text: string }
	| { person: string; service: string; none: 'no_row' | 'past' | 'not_on' | 'no_email' };

const json = (body: unknown, status = 200) =>
	new Response(JSON.stringify(body), {
		status,
		headers: { 'content-type': 'application/json', 'cache-control': 'no-store' }
	});

/**
 * Body: { ts, payload, sig }; payload is the JSON string
 * {"kind":"wednesday","purpose":"preview","people":[{"person","service"}]}.
 */
export async function handleEmails(
	env: EmailsEnv,
	request: Request,
	now = Date.now()
): Promise<Response> {
	if (!env.LINK_SECRET) return json({ ok: false, reason: 'not_switched_on' }, 404);
	if (!(request.headers.get('content-type') ?? '').toLowerCase().startsWith('application/json')) {
		return json({ ok: false, reason: 'content_type' }, 415);
	}
	const text = await request.text();
	if (text.length > MAX_BODY) return json({ ok: false, reason: 'too_large' }, 413);
	let msg: unknown;
	try {
		msg = JSON.parse(text);
	} catch {
		return json({ ok: false, reason: 'malformed' }, 400);
	}
	const v = await verify(env.SHEET_SECRET, msg, now);
	if (!v.ok) {
		console.warn('emails refused', v.reason);
		return json({ ok: false, reason: v.reason }, 401);
	}
	const p = v.payload as { kind?: unknown; purpose?: unknown; people?: unknown } | null;
	if (!p || !Array.isArray(p.people)) return json({ ok: false, reason: 'malformed' }, 400);
	if (!isEmailKind(p.kind)) return json({ ok: false, reason: 'bad_kind' }, 400);
	if (p.purpose !== 'preview' && p.purpose !== 'send') {
		return json({ ok: false, reason: 'bad_purpose' }, 400);
	}
	if (p.people.length > MAX_EMAILS) return json({ ok: false, reason: 'too_many' }, 413);
	const pairs: { person: string; service: string }[] = [];
	for (const raw of p.people) {
		const e = raw as { person?: unknown; service?: unknown } | null;
		if (typeof e?.person !== 'string' || typeof e?.service !== 'string') {
			return json({ ok: false, reason: 'malformed' }, 400);
		}
		pairs.push({ person: e.person, service: e.service });
	}

	const kind: EmailKind = p.kind;
	const today = todayIso(new Date(now));
	const url = new URL(request.url);
	const copy = await emailCopyFor(env.DB, kind);
	const rows = new Map<string, Awaited<ReturnType<typeof getService>>>();
	const emails: EmailAnswer[] = [];
	for (const { person, service: id } of pairs) {
		if (!rows.has(id)) rows.set(id, await getService(env.DB, id));
		const row = rows.get(id);
		if (!row) {
			emails.push({ person, service: id, none: 'no_row' });
			continue;
		}
		if (row.date < today) {
			emails.push({ person, service: id, none: 'past' });
			continue;
		}
		const hasJob = jobsOf(row, person).length > 0;
		const kinds: readonly GoKind[] = hasJob
			? KINDS
			: onTeamWithoutJob(row, person)
				? ['sunday']
				: [];
		if (kind === 'friday' && !hasJob) {
			emails.push({ person, service: id, none: 'not_on' });
			continue;
		}
		const links = kinds.length ? await linksFor(env, person, id, kinds, now, url) : {};
		const built = await buildEmailFor(env.DB, env, { person, kind, row, today, url, links, copy });
		if (!built.preview) {
			emails.push({ person, service: id, none: 'no_email' });
			continue;
		}
		const { subject, html, text: plain } = built.preview;
		emails.push({ person, service: id, subject, html, text: plain });
	}

	await env.DB.prepare(
		`INSERT INTO email_sends (kind, purpose, people, built, subject, at) VALUES (?, ?, ?, ?, ?, ?)`
	)
		.bind(
			kind,
			p.purpose,
			pairs.length,
			emails.filter((e) => 'html' in e).length,
			copy.subject,
			new Date(now).toISOString()
		)
		.run();
	return json({ ok: true, emails });
}

export interface SendRow {
	id: number;
	kind: EmailKind;
	purpose: 'preview' | 'send';
	people: number;
	built: number;
	subject: string;
	at: string;
}

/** Newest first, for /admin/emails/history. */
export async function listSends(db: D1Database, limit = 200): Promise<SendRow[]> {
	const { results } = await db
		.prepare(
			`SELECT id, kind, purpose, people, built, subject, at FROM email_sends ORDER BY at DESC, id DESC LIMIT ?`
		)
		.bind(limit)
		.all<SendRow>();
	return results;
}
