// The sign-in form's two steps, kept apart from the routes so the tests can run them:
// 1. requestSignIn: one email with a link and a 6-digit code (auth.ts sendMagicLink).
// 2. verifyCode: the typed code, through Better Auth's email OTP sign-in.
// Every answer is the same whether or not the email is on the Roster. Codes are never logged.
import { APIError } from 'better-auth/api';
import type { Auth } from './auth.js';
import { SHARED_HEADER } from './auth.js';
import { decoyChildAddress, findChildLink, childAddress, isChildAddress } from './guardians.js';
import { LIMITS, hit, limitKey, reset, used } from './signin-limits.js';

export interface SignInDeps {
	auth: Auth;
	db: D1Database;
	/** The caller's network address (getClientAddress), or 'unknown'. */
	ip: string;
	headers: Headers;
}

export type RequestResult = { ok: true } | { ok: false; problem: 'limited' | 'failed' };

/**
 * "My guardian gets my emails" (docs/REFERENCE.md "Signing in through a guardian"): the guardian's
 * address and the child's first name, as typed. The answer is the address the code screen will
 * be for, and it is the same KIND of thing whether or not they match a live link: a link's
 * synthetic child address, or a decoy no link owns. Nothing here says which, and the only email
 * that can follow is the one auth.ts sends to the guardian's own inbox.
 */
export async function childSignInAddress(
	db: D1Database,
	guardianEmail: string,
	childName: string
): Promise<string> {
	const link = await findChildLink(db, guardianEmail, childName);
	return link
		? childAddress(link.id)
		: decoyChildAddress(`${guardianEmail.trim().toLowerCase()}|${childName.trim().toLowerCase()}`);
}

/** Asks Better Auth for the sign-in email. `next` is already a safe path (safeNext). `child` is set
 *  only when the address came from childSignInAddress (or the server's own pending cookie): the plain
 *  form never accepts an address on the child domain, so no one can aim emails at a guardian. */
export async function requestSignIn(
	d: SignInDeps,
	p: { email: string; next: string; shared: boolean; child?: boolean }
): Promise<RequestResult> {
	if (!(await hit(d.db, await limitKey('send-ip', d.ip), LIMITS.sendPerIp))) {
		return { ok: false, problem: 'limited' };
	}
	// Same answer as any other address, and nothing sent.
	if (isChildAddress(p.email) && !p.child) return { ok: true };
	const back = `/welcome?next=${encodeURIComponent(p.next)}${p.shared ? '&shared=1' : ''}`;
	try {
		await d.auth.api.signInMagicLink({
			body: {
				email: p.email,
				callbackURL: back,
				newUserCallbackURL: back,
				errorCallbackURL: '/sign-in?error=link'
			},
			headers: d.headers
		});
	} catch (e) {
		if (e instanceof APIError && e.statusCode === 429) return { ok: false, problem: 'limited' };
		console.error('[sign-in] sign-in email request failed', (e as Error).message);
		return { ok: false, problem: 'failed' };
	}
	// A new email means a new code, so its wrong tries start again (for every address alike).
	await reset(d.db, await limitKey('wrong', p.email));
	return { ok: true };
}

export type CodeProblem = 'format' | 'wrong' | 'locked' | 'limited' | 'failed';
export type VerifyResult = { ok: true; token: string } | { ok: false; problem: CodeProblem };

/** Only the digits of what was typed or pasted ("123 456" and "123-456" both work). */
export function cleanCode(typed: string): string {
	return typed.replace(/\D/g, '');
}

export async function verifyCode(
	d: SignInDeps,
	p: { email: string; code: string; shared: boolean }
): Promise<VerifyResult> {
	const code = cleanCode(p.code);
	if (code.length !== 6) return { ok: false, problem: 'format' };
	if (!(await hit(d.db, await limitKey('code-ip', d.ip), LIMITS.codePerIp))) {
		return { ok: false, problem: 'limited' };
	}
	const wrongKey = await limitKey('wrong', p.email);
	const hourKey = await limitKey('wrong-hour', p.email);
	const lockedNow = async () =>
		(await used(d.db, wrongKey, LIMITS.wrongPerEmail)) >= LIMITS.wrongPerEmail.max ||
		(await used(d.db, hourKey, LIMITS.wrongPerEmailHour)) >= LIMITS.wrongPerEmailHour.max;
	if (await lockedNow()) return { ok: false, problem: 'locked' };
	const headers = new Headers(d.headers);
	headers.delete(SHARED_HEADER);
	if (p.shared) headers.set(SHARED_HEADER, '1');
	try {
		const res = await d.auth.api.signInEmailOTP({ body: { email: p.email, otp: code }, headers });
		return { ok: true, token: res.token };
	} catch (e) {
		const reason = e instanceof APIError ? String(e.body?.code ?? '') : '';
		if (reason === 'INVALID_OTP' || reason === 'OTP_EXPIRED' || reason === 'TOO_MANY_ATTEMPTS') {
			// An expired or used-up code reads the same as a wrong one, so the answer never
			// tells anyone whether an email is on the rota.
			await hit(d.db, wrongKey, LIMITS.wrongPerEmail);
			await hit(d.db, hourKey, LIMITS.wrongPerEmailHour);
			return { ok: false, problem: (await lockedNow()) ? 'locked' : 'wrong' };
		}
		console.error('[sign-in] code sign-in failed', reason || (e as Error).message);
		return { ok: false, problem: 'failed' };
	}
}

/** What the code screen says for each problem. Plain, warm, no jargon. */
export const CODE_PROBLEMS: Record<CodeProblem, string> = {
	format: 'The code is 6 numbers. Please type all six.',
	wrong:
		'That code did not work. Check the newest email from Crestview Media & Worship and try again. Codes last 10 minutes.',
	locked:
		'That code has had too many tries. Press "Send me a new email" below, then use the new code.',
	limited: 'Too many tries in a row. Please wait ten minutes, then try again.',
	failed: 'Something went wrong on our side. Please try again, or use the link in the email.'
};

// The code screen remembers which email it is for in a short-lived, http-only cookie on
// /sign-in, so the address never goes in a URL.
export const PENDING_COOKIE = 'cv_signin';

export interface Pending {
	email: string;
	next: string;
	shared: boolean;
}

export function encodePending(p: Pending): string {
	return JSON.stringify(p); // SvelteKit's cookies.set encodes it
}

export function decodePending(raw: string | undefined): Pending | null {
	if (!raw) return null;
	try {
		const v = JSON.parse(raw) as Partial<Pending>;
		if (typeof v.email !== 'string' || !v.email.includes('@')) return null;
		return {
			email: v.email,
			next: typeof v.next === 'string' ? v.next : '/my',
			shared: v.shared === true
		};
	} catch {
		return null;
	}
}
