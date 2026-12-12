// Cloudflare Turnstile for the public posts: "Try a Sunday" (/try, action `signup`) and the
// sign-in email form (/sign-in, action `signin`), which can cause an email, and "Stream not
// working?" on /watch (action `stream`), which lands on the booth's fault list. docs/REFERENCE.md
// "Bot check (Turnstile)". The browser gets a token from the widget; this checks it with
// Siteverify BEFORE the form's own limits, storage or email. Off (every check answers 'off')
// while either Worker secret is unset, so local dev, fixture mode and CI need nothing.
import { allowedOrigins, type OriginEnv } from './origin';

export interface TurnstileEnv extends OriginEnv {
	TURNSTILE_SECRET?: string;
	TURNSTILE_SITE_KEY?: string;
}

export type TurnstileAction = 'signup' | 'signin' | 'stream';

/**
 * ok: a fresh token for this form on one of the hub's addresses. off: switched off.
 * refused: no token, a used or forged one, the wrong form or address. unreachable: Siteverify
 * did not answer (the caller decides whether to fail closed).
 */
export type TurnstileVerdict = 'ok' | 'off' | 'refused' | 'unreachable';

/** The form field the widget fills. */
export const TOKEN_FIELD = 'cf-turnstile-response';
const SITEVERIFY = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';
const TIMEOUT_MS = 8000;

/** /try, the check said no: calm, no blame, and the same form stays open to try again. */
export const TRY_REFUSED =
	'That did not go through. Please try again, and if it keeps happening, find a leader after any service.';
/** /try, Siteverify did not answer: nothing was saved (fails closed). */
export const TRY_UNREACHABLE =
	'We could not send that just now, so nothing was saved. Please try again in a minute.';
/**
 * /sign-in: the same words as any other problem sending the code, so a refusal never reads
 * differently from the rest (and says nothing about who is on the Roster).
 */
export const SIGNIN_PROBLEM = 'Something went wrong on our side. Please try again in a minute.';

const set = (v: string | undefined) => typeof v === 'string' && v.trim() !== '';

/** Both secrets set: the widget shows and every post is checked. */
export const turnstileOn = (env: TurnstileEnv): boolean =>
	set(env.TURNSTILE_SECRET) && set(env.TURNSTILE_SITE_KEY);

/** The public site key for the browser, or null while the check is off. */
export const turnstileSiteKey = (env: TurnstileEnv): string | null =>
	turnstileOn(env) ? env.TURNSTILE_SITE_KEY!.trim() : null;

/** The hostnames a token may come from: the hub's addresses plus the one this post came to. */
export function expectedHostnames(env: TurnstileEnv, requestUrl: URL): Set<string> {
	const hosts = allowedOrigins(env).map((o) => new URL(o).hostname);
	return new Set([...hosts, requestUrl.hostname]);
}

interface SiteverifyAnswer {
	success?: boolean;
	action?: string;
	hostname?: string;
	'error-codes'?: string[];
}

/**
 * Checks the token with Siteverify: the visitor's IP, one idempotency key (so a retry after a
 * timeout is not counted as a second use), an 8 second limit and one retry on a network fault.
 * Never throws and never logs the token or the secret.
 */
export async function verifyTurnstile(
	env: TurnstileEnv,
	input: { token: unknown; ip: string; action: TurnstileAction; url: URL },
	fetcher: typeof fetch = fetch
): Promise<TurnstileVerdict> {
	if (!turnstileOn(env)) return 'off';
	const { token, ip, action, url } = input;
	if (typeof token !== 'string' || token.length === 0 || token.length > 2048) return 'refused';

	const body = new URLSearchParams({
		secret: env.TURNSTILE_SECRET!.trim(),
		response: token,
		idempotency_key: crypto.randomUUID()
	});
	if (ip && ip !== 'unknown') body.set('remoteip', ip);

	let answer: SiteverifyAnswer | null = null;
	for (let attempt = 0; attempt < 2 && !answer; attempt++) {
		try {
			const res = await fetcher(SITEVERIFY, {
				method: 'POST',
				headers: { 'content-type': 'application/x-www-form-urlencoded' },
				body,
				signal: AbortSignal.timeout(TIMEOUT_MS)
			});
			if (!res.ok) continue;
			answer = (await res.json()) as SiteverifyAnswer;
		} catch {
			// Timed out, no network or not JSON: try once more, then say so.
		}
	}
	if (!answer) return 'unreachable';
	if (answer.success !== true) return 'refused';
	if (answer.action !== action) return 'refused';
	if (!answer.hostname || !expectedHostnames(env, url).has(answer.hostname)) return 'refused';
	return 'ok';
}
