// Better Auth on D1: one sign-in email carrying a link AND a 6-digit code, then (optionally)
// a passkey. The rota Sheet's Apps Script sends the email (contract action sendSignIn), so
// there is no separate email service. Only people accessFor lets in (On rota, Setup C10
// coordinators, ADMIN_EMAILS, live grants) get an email, an account or a session: checked
// when the email is asked for, when the user row is made and when each session is made.
// hooks.server.ts checks again on every request.
//
// The code is Better Auth's email OTP plugin (hashed at rest, single use, 10 minutes, locked
// after 5 wrong tries, compared in constant time). Its own email is never used: the code is
// made inside sendMagicLink, so the person gets one email with both. Its public routes are
// switched off; codes are only checked through the hub's sign-in form (signin-code.ts), which
// adds the per-email and per-network limits.
import { betterAuth, type BetterAuthOptions, type BetterAuthPlugin } from 'better-auth';
import { APIError, createAuthMiddleware, getSessionFromCtx } from 'better-auth/api';
import { setSessionCookie } from 'better-auth/cookies';
import { emailOTP } from 'better-auth/plugins/email-otp';
import { magicLink } from 'better-auth/plugins/magic-link';
import { passkey } from '@better-auth/passkey';
import { SHARED_HEADER } from '#lib/shared-computer.js';
import { SHARED_SECONDS, isSharedSession } from './shared-session.js';
import { audit } from './db.js';
import { accessByEmail } from './sign-in-access.js';
import {
	childFirstName,
	childLinkId,
	getLink,
	guardianAddress,
	isChildAddress
} from './guardians.js';
import { LIMITS, hit, limitKey } from './signin-limits.js';
import { noteSignIn } from './passkey-offer.js';

/** Sessions last six months and slide forward once a day while someone uses the app. */
export const SESSION_SECONDS = 60 * 60 * 24 * 180;
export const SESSION_REFRESH_SECONDS = 60 * 60 * 24;
/** How long the session cookie cache stands in for the session lookup (see `cookieCache`). */
export const SESSION_CACHE_SECONDS = 60;
/** The emailed link works for 20 minutes (older readers may take a while to find it). */
export const LINK_SECONDS = 60 * 20;
/** The emailed code works for 10 minutes, once, and 5 wrong tries end it. */
export const CODE_SECONDS = 60 * 10;
export const CODE_TRIES = 5;
/** Set by the hub's own code form on its server-side call (the public route is switched off) and
 *  by the sign-in page on a passkey sign-in. */
export { SHARED_HEADER, SHARED_SECONDS, isSharedSession };

/** `child` is the child's first name when the email goes to a guardian for a linked child
 *  (contract 1.13): `email` is then the guardian's real address, never the child's synthetic one. */
export type SendSignIn = (
	email: string,
	url: string,
	code?: string,
	child?: string
) => Promise<void>;

export interface AuthDeps {
	/** Database Better Auth stores its tables in (the D1 binding, or node:sqlite in tests). */
	database: BetterAuthOptions['database'];
	/** The rota mirror, for the Roster check. Same D1 in production. */
	rotaDb: D1Database;
	secret: string;
	/** https://host of this request; passkeys are bound to its host name. */
	origin: string;
	/** Other addresses the hub answers on (EXTRA_ORIGINS, PUBLIC_ORIGIN); trusted besides `origin`. */
	otherOrigins?: string[];
	send: SendSignIn;
	background?: (p: Promise<unknown>) => void;
	/** sveltekitCookies(getRequestEvent) in the app, so server-side calls can set cookies. */
	cookiePlugin?: BetterAuthPlugin;
	/** The ADMIN_EMAILS secret: admins may sign in even when not on the Roster. */
	adminEmails?: string;
}

/** Public routes the hub never uses: the email OTP plugin's, and the magic link's send route. The
 *  sign-in form calls auth.api on the server (after the bot check and the limits), which these
 *  switches do not affect; a direct POST would skip both. */
export const OFF_PATHS = [
	'/sign-in/magic-link',
	'/email-otp/send-verification-otp',
	'/email-otp/check-verification-otp',
	'/email-otp/verify-email',
	'/sign-in/email-otp',
	'/email-otp/request-password-reset',
	'/forget-password/email-otp',
	'/email-otp/reset-password',
	'/email-otp/request-email-change',
	'/email-otp/change-email'
];

/** Did this sign-in ask for a shared-computer session? The code form and the passkey button set
 *  SHARED_HEADER; the emailed link carries shared=1 inside its callbackURL. */
export function wantsShared(ctx: {
	path?: string;
	headers?: Headers;
	query?: Record<string, unknown>;
}) {
	if (ctx.path === '/sign-in/email-otp' || ctx.path === '/passkey/verify-authentication')
		return ctx.headers?.get(SHARED_HEADER) === '1';
	const back = typeof ctx.query?.callbackURL === 'string' ? ctx.query.callbackURL : '';
	if (!back) return false;
	try {
		return new URL(back, 'https://hub.invalid').searchParams.get('shared') === '1';
	} catch {
		return false;
	}
}

/** Removes Set-Cookie lines for one cookie name, so the shared-computer cookie replaces the
 *  long-lived one on the wire instead of following it. */
function dropSetCookie(headers: Headers | null | undefined, name: string) {
	if (!headers) return;
	const keep = headers.getSetCookie().filter((c) => !c.startsWith(`${name}=`));
	headers.delete('set-cookie');
	for (const c of keep) headers.append('set-cookie', c);
}

/** Shared computers: a new session from the code form, the link or a passkey is cut to SHARED_SECONDS,
 *  marked shared, and its cookie has no expiry (Better Auth's "don't remember me", which also
 *  stops the session sliding forward). Passkey enrolment is refused on such a session. */
function sharedComputer(): BetterAuthPlugin {
	return {
		id: 'cv-shared-computer',
		hooks: {
			before: [
				{
					matcher: (ctx) =>
						ctx.path === '/passkey/generate-register-options' ||
						ctx.path === '/passkey/verify-registration',
					handler: createAuthMiddleware(async (ctx) => {
						const current = await getSessionFromCtx(ctx);
						if (current && isSharedSession(current.session)) {
							throw new APIError('FORBIDDEN', { message: 'Not on a shared computer' });
						}
						// A linked child signs in through their guardian's inbox every time: a passkey
						// would let a device skip it.
						if (current && isChildAddress(current.user.email)) {
							throw new APIError('FORBIDDEN', { message: 'Not for a linked child' });
						}
					})
				}
			],
			after: [
				{
					matcher: (ctx) =>
						ctx.path === '/sign-in/email-otp' ||
						ctx.path === '/magic-link/verify' ||
						ctx.path === '/passkey/verify-authentication',
					handler: createAuthMiddleware(async (ctx) => {
						const fresh = ctx.context.newSession;
						if (!fresh || !wantsShared(ctx)) return;
						const expiresAt = new Date(Date.now() + SHARED_SECONDS * 1000);
						await ctx.context.internalAdapter.updateSession(fresh.session.token, {
							expiresAt,
							shared: true
						});
						dropSetCookie(ctx.context.responseHeaders, ctx.context.authCookies.sessionToken.name);
						await setSessionCookie(
							ctx,
							{ session: { ...fresh.session, expiresAt, shared: true }, user: fresh.user },
							true
						);
					})
				}
			]
		}
	};
}

/** What sendMagicLink needs of the finished instance (built below, used later). */
interface CodeMaker {
	$context: Promise<{
		internalAdapter: { deleteVerificationByIdentifier(identifier: string): Promise<unknown> };
	}>;
	api: {
		createVerificationOTP(a: { body: { email: string; type: 'sign-in' } }): Promise<string>;
	};
}

export function buildAuth(deps: AuthDeps) {
	const { rotaDb } = deps;
	const allowed = (email: string | null | undefined) =>
		accessByEmail(rotaDb, email, deps.adminEmails);
	const host = new URL(deps.origin).hostname;
	let self: CodeMaker | undefined;

	/** A fresh code for this email. The previous one stops working, so the newest email is
	 *  always the one to use, and its 5 tries start again. */
	async function newCode(email: string): Promise<string | undefined> {
		if (!self) return undefined;
		const ctx = await self.$context;
		await ctx.internalAdapter.deleteVerificationByIdentifier(`sign-in-otp-${email}`);
		return self.api.createVerificationOTP({ body: { email, type: 'sign-in' } });
	}

	/** A linked child signing in (docs/REFERENCE.md "Signing in through a guardian"): `email` is the
	 *  child's synthetic address. The one email goes to the guardian's real address, saying who is
	 *  signing in. Nothing resolves = nothing sent and no sign. Never logs an address or a code. */
	async function sendChildSignIn(email: string, url: string) {
		const id = childLinkId(email);
		const link = id === null ? null : await getLink(rotaDb, id);
		const person = link ? await allowed(email) : null;
		const to = link && person ? await guardianAddress(rotaDb, link) : null;
		if (!link || !person || !to) {
			await audit(rotaDb, 'app', 'sign-in refused', { reason: 'not allowed' });
			return;
		}
		const keyed = email.trim().toLowerCase();
		if (
			!(await hit(rotaDb, await limitKey('send-email', keyed), LIMITS.sendPerEmail)) ||
			!(await hit(rotaDb, await limitKey('send-guardian', to), LIMITS.sendPerGuardian))
		) {
			await audit(rotaDb, 'app', 'sign-in email limited', { link: link.id });
			return;
		}
		await deps.send(to, url, await newCode(keyed), childFirstName(person.name) || undefined);
		await audit(rotaDb, 'app', 'sign-in link sent', { link: link.id });
	}

	/** Roster check, the per-address limit, then the one email with the link and the code. */
	async function sendSignIn(email: string, url: string) {
		if (isChildAddress(email)) return sendChildSignIn(email, url);
		const person = await allowed(email);
		if (!person) {
			// Same answer to the browser either way; only the audit knows.
			await audit(rotaDb, 'app', 'sign-in refused', { reason: 'not allowed' });
			return;
		}
		const to = email.trim().toLowerCase();
		if (!(await hit(rotaDb, await limitKey('send-email', to), LIMITS.sendPerEmail))) {
			await audit(rotaDb, person.name, 'sign-in email limited');
			return;
		}
		await deps.send(to, url, await newCode(to));
		await audit(rotaDb, person.name, 'sign-in link sent');
	}

	const auth = betterAuth({
		appName: 'Crestview Media & Worship',
		baseURL: deps.origin,
		secret: deps.secret,
		database: deps.database,
		trustedOrigins: [...new Set([deps.origin, ...(deps.otherOrigins ?? [])])],
		telemetry: { enabled: false },
		disabledPaths: OFF_PATHS,
		session: {
			expiresIn: SESSION_SECONDS,
			updateAge: SESSION_REFRESH_SECONDS,
			// The session and user rows, kept in an encrypted cookie for a minute (docs/PERFORMANCE.md):
			// a page opened within a minute of the last skips two D1 round trips. It only stands in
			// for a valid session cookie, never alone. Trade-off: "Sign out other devices" and a
			// session deleted by hand reach a device already open within SESSION_CACHE_SECONDS. Who
			// may sign in (accessFor) is still checked against the data on every request.
			cookieCache: { enabled: true, maxAge: SESSION_CACHE_SECONDS, strategy: 'jwe' },
			additionalFields: {
				shared: { type: 'boolean', required: false, defaultValue: false, input: false }
			}
		},
		rateLimit: { enabled: true, storage: 'database', window: 60, max: 30 },
		advanced: {
			// The schema is ours: migrations/ (scripts/auth-schema.mjs) create the auth tables. Better
			// Auth's own check read every table's columns and indexes, about 150 D1 calls, on each
			// fresh Worker's first sign-in lookup (docs/PERFORMANCE.md).
			database: { validateSchema: false },
			...(deps.background ? { backgroundTasks: { handler: deps.background } } : {})
		},
		databaseHooks: {
			user: {
				create: {
					before: async (user) => {
						const who = await allowed(user.email);
						if (!who) return false;
						return { data: { ...user, name: who.name } };
					}
				}
			},
			session: {
				create: {
					before: async (session) => {
						const row = await rotaDb
							.prepare(`SELECT email FROM "user" WHERE id = ?`)
							.bind(session.userId)
							.first<{ email: string }>();
						return (await allowed(row?.email)) ? undefined : false;
					},
					// A worship leader's "Bring them in" waits for this first sign-in to make the band or
					// choir place (bring-in.ts). One small read when nothing waits; never stops a sign-in.
					after: async (session) => {
						const work = (async () => {
							const row = await rotaDb
								.prepare(`SELECT email FROM "user" WHERE id = ?`)
								.bind(session.userId)
								.first<{ email: string }>();
							const { settleBringIn } = await import('./bring-in.js');
							await settleBringIn(rotaDb, row?.email, deps.secret);
						})().catch(() => {});
						// Counted for the one passkey offer in For you (passkey-offer.ts).
						const counted = noteSignIn(rotaDb, session.userId).catch(() => {});
						const both = Promise.all([work, counted]);
						if (deps.background) deps.background(both);
						else await both;
					}
				}
			}
		},
		plugins: [
			magicLink({
				expiresIn: LINK_SECONDS,
				storeToken: 'hashed',
				rateLimit: { window: 60 * 10, max: 5 },
				// The Roster check, the limit and the send run in the background when the Worker gives
				// a waitUntil, so the answer comes back at once whether or not the address is known.
				sendMagicLink: async ({ email, url }) => {
					const work = sendSignIn(email, url);
					if (deps.background) deps.background(work.catch(() => {}));
					else await work;
				}
			}),
			emailOTP({
				otpLength: 6,
				expiresIn: CODE_SECONDS,
				storeOTP: 'hashed',
				allowedAttempts: CODE_TRIES,
				// Never called: the code goes out inside the sign-in email (sendMagicLink above),
				// and the route that would call this is switched off (OFF_PATHS).
				sendVerificationOTP: async () => {}
			}),
			passkey({
				rpID: host,
				rpName: 'Crestview Media & Worship',
				origin: deps.origin,
				authenticatorSelection: { residentKey: 'preferred', userVerification: 'required' }
			}),
			sharedComputer(),
			// Must stay last (Better Auth warns otherwise).
			...(deps.cookiePlugin ? [deps.cookiePlugin] : [])
		]
	});
	self = auth as unknown as CodeMaker;
	return auth;
}

export type Auth = ReturnType<typeof buildAuth>;
