// The hub's own mail sender (docs/CREATIVE-SPLIT-PLAN.md step 4, option B; docs/REFERENCE.md
// "Hub mail"). Two transports, both off until switched on, and no request at all while off:
//
// - `api`: a mail service over HTTPS in Resend's API shape (POST /emails, bearer key). On when
//   the Worker secrets MAIL_API_KEY and MAIL_FROM are both set. It wins when configured.
// - `relay`: the Sheet script's `sendTeamMail` (contract 1.14) through callAction, only while the
//   Worker secret MAIL_RELAY is exactly `on` and a Sheet is connected. The script keeps its own
//   switch (SITE_TEAM_MAIL), caps and quota headroom; any refusal reads as "not sent".
//
// MAIL_TEST_TO (one address) is the test mode: every hub email except sign-in goes there only, the subject
// tagged [TEST] and a line saying who it would have gone to. Set but not a valid address = the
// hub sender counts as off, so it can never reach a real person by mistake.
//
// `sendMail` never throws and never logs an address, a subject, a body or a key: only the
// transport and a reason. Callers fall back to the script's own email when it answers not sent.
import { isBareEmail } from '#lib/contact-link.js';
import { callAction, isFake, scriptRetired, type SheetEnv } from './sheet.js';

export interface MailEnv extends SheetEnv {
	MAIL_API_KEY?: string;
	/** "Crestview Media <media@example.org>" or a bare address, on the domain the service verified. */
	MAIL_FROM?: string;
	MAIL_RELAY?: string;
	/** One bare address replies go to (Resend's reply_to), set as a Worker secret, never in the repo. Not on sign-in. */
	MAIL_REPLY_TO?: string;
	MAIL_TEST_TO?: string;
	MAIL_SIGNIN?: string;
	MAIL_ENQUIRY?: string;
}

export interface Mail {
	to: string;
	subject: string;
	text: string;
	html: string;
	/** Sender name for this email, in place of MAIL_FROM's (the relay's own is the Creative team's). */
	fromName?: string;
	/** A short kind ("sign-in", "enquiry"), sent as a Resend tag so its log can be filtered. Never a person. */
	tag?: string;
	/** The person's "stop these emails" page (https, the hub's own): sent as List-Unsubscribe.
	 *  Only for emails a person may stop (the Friday reminder, the Creative emails), never sign-in. */
	unsubscribe?: string;
	/** An https address that takes the RFC 8058 one-click POST (`List-Unsubscribe=One-Click`) for
	 *  this person and kind. Given, it is the List-Unsubscribe address and List-Unsubscribe-Post is
	 *  sent; the route behind it must accept a cross-site form POST with no Origin. */
	oneClick?: string;
	/** Calendar files and the like, small (MAIL_LIMITS.attachment each). The relay drops them. */
	attachments?: MailAttachment[];
}

export interface MailAttachment {
	/** "sunday.ics": letters, digits, dots and dashes only. */
	filename: string;
	contentType: 'text/calendar';
	/** The file's text (UTF-8). */
	content: string;
}

export type MailTransport = 'api' | 'relay';

export type MailResult =
	| { ok: true; via: MailTransport; test: boolean }
	| { ok: false; reason: 'off' | 'invalid' | 'limited' | 'refused' | 'unreachable' };

/** The mail service's free plan: 100 emails a day, counted on its own (UTC) day. */
export const DAY_LIMIT = 100;
/** Kept back for sign-in codes, so nothing else can take the last of the day. */
export const SIGNIN_RESERVE = 10;

/**
 * Take one of today's sends, or say there are none left: one guarded upsert, so two sends at once
 * can never both take the last one. Sign-in may use all of the day; everything else stops
 * SIGNIN_RESERVE short. A database that cannot answer lets the send through (a code must still go).
 */
export async function reserveSend(env: MailEnv, tag?: string, now = new Date()): Promise<boolean> {
	if (!env.DB) return true;
	const limit = tag === 'sign-in' ? DAY_LIMIT : DAY_LIMIT - SIGNIN_RESERVE;
	try {
		const r = await env.DB.prepare(
			`INSERT INTO mail_sends (day, n) VALUES (?1, 1)
			 ON CONFLICT (day) DO UPDATE SET n = n + 1 WHERE n < ?2`
		)
			.bind(now.toISOString().slice(0, 10), limit)
			.run();
		return r.meta.changes > 0;
	} catch (e) {
		console.error('[mail] send count failed', (e as Error).name);
		return true;
	}
}

/** Where replies go: the one address in MAIL_REPLY_TO, if it is a bare address; never on sign-in. */
function replyTo(env: MailEnv, mail: Mail): string {
	const to = env.MAIL_REPLY_TO?.trim() ?? '';
	return mail.tag !== 'sign-in' && isBareEmail(to) ? to : '';
}

/** Resend's send endpoint. One address, fixed: never from a setting. */
export const MAIL_API_URL = 'https://api.resend.com/emails';
/** The same limits as the script's relay (contract 1.14), so a mail fits either transport. */
export const MAIL_LIMITS = {
	to: 200,
	subject: 150,
	text: 20_000,
	html: 100_000,
	attachment: 20_000,
	attachments: 3
} as const;
const TIMEOUT_MS = 10_000;

/** A bare address, or "Name <address>" with a short plain name. */
export function isFromAddress(v: string | undefined): boolean {
	if (!v) return false;
	const s = v.trim();
	if (isBareEmail(s)) return true;
	const m = /^([^<>\r\n"]{1,60}) <([^<>\s]+)>$/.exec(s);
	return !!m && isBareEmail(m[2]);
}

/** The test address, when test mode is set; `false` when it is set but not one valid address. */
function testTo(env: MailEnv): string | null | false {
	const t = env.MAIL_TEST_TO?.trim();
	if (!t) return null;
	return isBareEmail(t) && t.length <= MAIL_LIMITS.to ? t : false;
}

/** Which transport the hub would use now, or null when it has no sender (nothing is sent). */
export function mailTransport(env: MailEnv): MailTransport | null {
	if (testTo(env) === false) return null;
	if (env.MAIL_API_KEY?.trim() && isFromAddress(env.MAIL_FROM)) return 'api';
	// The relay is the script's Gmail: never once the script is retired.
	if (env.MAIL_RELAY === 'on' && !isFake(env) && !scriptRetired(env)) return 'relay';
	return null;
}

/**
 * One hub email's own switch (exactly `on`). Off, the script sends it as before. Once the script
 * is retired the hub is the only sender, so the switch counts as on.
 */
export function hubMailOn(env: MailEnv, kind: 'signin' | 'enquiry'): boolean {
	if (scriptRetired(env)) return true;
	return (kind === 'signin' ? env.MAIL_SIGNIN : env.MAIL_ENQUIRY) === 'on';
}

/** Both: the switch is on AND a sender is configured. Otherwise the script path runs. */
export const hubSends = (env: MailEnv, kind: 'signin' | 'enquiry'): boolean =>
	hubMailOn(env, kind) && mailTransport(env) !== null;

const escHtml = (s: string) =>
	s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** A plain banner across the top of a test copy, inside its <body> so the email still renders. */
export function withBanner(html: string, line: string): string {
	const banner =
		`<div style="background:#fff3bf;color:#3b2f00;padding:10px 16px;font-family:Arial,sans-serif;font-size:14px;line-height:20px;text-align:center">` +
		`${escHtml(line)}</div>`;
	return /<body[^>]*>/.test(html) ? html.replace(/<body[^>]*>/, (m) => m + banner) : banner + html;
}

/** The test-mode copy: to the test address, tagged, saying who it was for. */
export function inTestMode(mail: Mail, to: string): Mail {
	const line = `TEST MODE: this would have gone to ${mail.to}.`;
	return {
		to,
		fromName: mail.fromName,
		tag: mail.tag,
		attachments: mail.attachments,
		// A sample send arrives already tagged: one [TEST], never two.
		subject: `[TEST] ${mail.subject.replace(/^\[TEST\] /, '')}`.slice(0, MAIL_LIMITS.subject),
		text: `${line}\n\n${mail.text}`,
		html: withBanner(mail.html, line)
	};
}

function fits(mail: Mail): boolean {
	const to = mail.to.trim();
	return (
		isBareEmail(to) &&
		to.length <= MAIL_LIMITS.to &&
		mail.subject.trim().length > 0 &&
		mail.subject.length <= MAIL_LIMITS.subject &&
		!/[\r\n]/.test(mail.subject) &&
		mail.text.length > 0 &&
		mail.text.length <= MAIL_LIMITS.text &&
		mail.html.length > 0 &&
		mail.html.length <= MAIL_LIMITS.html &&
		(!mail.oneClick || HTTPS.test(mail.oneClick)) &&
		(!mail.unsubscribe || HTTPS.test(mail.unsubscribe)) &&
		(mail.attachments ?? []).length <= MAIL_LIMITS.attachments &&
		(mail.attachments ?? []).every(
			(a) =>
				/^[a-z0-9][a-z0-9.-]{0,60}$/i.test(a.filename) &&
				a.content.length > 0 &&
				a.content.length <= MAIL_LIMITS.attachment
		)
	);
}

/** A whole https address with nothing that could break out of a header's angle brackets. */
const HTTPS = /^https:\/\/[^\s<>"]+$/;

/** MAIL_FROM's address under another name; the name is quoted, as it may hold a comma. */
export function fromAs(from: string, name?: string): string {
	const f = from.trim();
	if (!name) return f;
	const address = /<([^<>]+)>$/.exec(f)?.[1] ?? f;
	return `"${name.replace(/["\\<>\r\n]/g, '')}" <${address}>`;
}

/**
 * The extra headers of one send. X-Entity-Ref-ID is new every time, so Gmail never threads two
 * sign-in codes (or two Friday reminders) into one conversation. List-Unsubscribe points at the
 * person's own "stop these emails" page. List-Unsubscribe-Post (RFC 8058 one-click) only with a
 * `oneClick` address: a one-click POST is a cross-site form POST with no Origin, which a plain
 * SvelteKit form action refuses, so it needs a route built to take it (docs/REFERENCE.md "Hub mail").
 */
export function mailHeaders(mail: Pick<Mail, 'unsubscribe' | 'oneClick'>): Record<string, string> {
	const list = mail.oneClick ?? mail.unsubscribe;
	return {
		'X-Entity-Ref-ID': crypto.randomUUID(),
		...(list ? { 'List-Unsubscribe': `<${list}>` } : {}),
		...(mail.oneClick ? { 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' } : {})
	};
}

/** UTF-8 text as base64, for an attachment. */
export function base64(text: string): string {
	let bin = '';
	for (const b of new TextEncoder().encode(text)) bin += String.fromCharCode(b);
	return btoa(bin);
}

export interface MailDeps {
	fetch?: typeof fetch;
	call?: typeof callAction;
}

/** Send one email by the configured transport. Never throws; never logs who or what. */
export async function sendMail(
	env: MailEnv,
	original: Mail,
	deps: MailDeps = {}
): Promise<MailResult> {
	const via = mailTransport(env);
	if (!via) return { ok: false, reason: 'off' };
	// The sign-in email only goes to whoever asked for it, so test mode leaves it alone:
	// redirected, nobody could sign in while another kind of email is being tried out.
	const test = original.tag === 'sign-in' ? null : testTo(env);
	const mail = test ? inTestMode(original, test) : original;
	if (!fits(mail)) return { ok: false, reason: 'invalid' };
	const isTest = !!test;
	try {
		if (via === 'api') {
			if (!(await reserveSend(env, mail.tag))) return { ok: false, reason: 'limited' };
			const res = await (deps.fetch ?? fetch)(MAIL_API_URL, {
				method: 'POST',
				headers: {
					authorization: `Bearer ${env.MAIL_API_KEY!.trim()}`,
					'content-type': 'application/json'
				},
				body: JSON.stringify({
					from: fromAs(env.MAIL_FROM!, mail.fromName),
					to: [mail.to.trim()],
					subject: mail.subject.trim(),
					...(replyTo(env, mail) ? { reply_to: [replyTo(env, mail)] } : {}),
					text: mail.text,
					html: mail.html,
					...(mail.tag && /^[a-z0-9_-]{1,40}$/.test(mail.tag)
						? { tags: [{ name: 'kind', value: mail.tag }] }
						: {}),
					headers: mailHeaders(mail),
					...(mail.attachments?.length
						? {
								attachments: mail.attachments.map((a) => ({
									filename: a.filename,
									content: base64(a.content),
									content_type: a.contentType
								}))
							}
						: {})
				}),
				signal: AbortSignal.timeout(TIMEOUT_MS)
			});
			if (res.ok) return { ok: true, via, test: isTest };
			console.error(`[mail] api send failed: HTTP ${res.status}`);
			if (res.status === 429) return { ok: false, reason: 'limited' };
			if (res.status >= 500) return { ok: false, reason: 'unreachable' };
			return { ok: false, reason: 'refused' };
		}
		const res = await (deps.call ?? callAction)(env, {
			action: 'sendTeamMail',
			by: 'app',
			to: mail.to.trim(),
			subject: mail.subject.trim(),
			text: mail.text,
			html: mail.html
		});
		if (res.ok) return { ok: true, via, test: isTest };
		console.error(`[mail] relay send failed: ${res.reason}`);
		if (res.reason === 'limited' || res.reason === 'locked')
			return { ok: false, reason: 'limited' };
		if (res.reason === 'unreachable') return { ok: false, reason: 'unreachable' };
		return { ok: false, reason: 'refused' };
	} catch (e) {
		console.error(`[mail] ${via} send failed: ${(e as Error).name}`);
		return { ok: false, reason: 'unreachable' };
	}
}
