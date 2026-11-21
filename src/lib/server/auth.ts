// Better Auth on D1: an emailed sign-in link first, then (optionally) a passkey.
// The rota Sheet's Apps Script sends the email (contract action sendSignIn), so there is
// no separate email service. Only Roster people with status "On rota" get a link, get
// an account or get a session: checked when the link is asked for, when the user row is
// made and when each session is made. hooks.server.ts checks again on every request.
import { betterAuth, type BetterAuthOptions, type BetterAuthPlugin } from 'better-auth';
import { magicLink } from 'better-auth/plugins/magic-link';
import { passkey } from '@better-auth/passkey';
import { audit, personByEmail } from './db.js';
import { isEligible } from './access.js';

/** Sessions last six months and slide forward once a day while someone uses the app. */
export const SESSION_SECONDS = 60 * 60 * 24 * 180;
export const SESSION_REFRESH_SECONDS = 60 * 60 * 24;
/** The emailed link works for 20 minutes (older readers may take a while to find it). */
export const LINK_SECONDS = 60 * 20;

export type SendLink = (email: string, url: string) => Promise<void>;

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
	send: SendLink;
	background?: (p: Promise<unknown>) => void;
	/** sveltekitCookies(getRequestEvent) in the app, so server-side calls can set cookies. */
	cookiePlugin?: BetterAuthPlugin;
}

async function eligiblePerson(db: D1Database, email: string | null | undefined) {
	if (!email) return null;
	const person = await personByEmail(db, email);
	return isEligible(person) ? person : null;
}

export function buildAuth(deps: AuthDeps) {
	const { rotaDb } = deps;
	const host = new URL(deps.origin).hostname;
	return betterAuth({
		appName: 'Crestview Media Team',
		baseURL: deps.origin,
		secret: deps.secret,
		database: deps.database,
		trustedOrigins: [...new Set([deps.origin, ...(deps.otherOrigins ?? [])])],
		telemetry: { enabled: false },
		session: {
			expiresIn: SESSION_SECONDS,
			updateAge: SESSION_REFRESH_SECONDS
		},
		rateLimit: { enabled: true, storage: 'database', window: 60, max: 30 },
		advanced: deps.background ? { backgroundTasks: { handler: deps.background } } : undefined,
		databaseHooks: {
			user: {
				create: {
					before: async (user) => {
						const person = await eligiblePerson(rotaDb, user.email);
						if (!person) return false;
						return { data: { ...user, name: person.rota } };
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
						return (await eligiblePerson(rotaDb, row?.email)) ? undefined : false;
					}
				}
			}
		},
		plugins: [
			magicLink({
				expiresIn: LINK_SECONDS,
				storeToken: 'hashed',
				rateLimit: { window: 60 * 10, max: 5 },
				sendMagicLink: async ({ email, url }) => {
					const person = await eligiblePerson(rotaDb, email);
					if (!person) {
						// Same answer to the browser either way; only the audit knows.
						await audit(rotaDb, 'app', 'sign-in refused', { reason: 'not on rota' });
						return;
					}
					await deps.send(email.trim().toLowerCase(), url);
					await audit(rotaDb, person.rota, 'sign-in link sent');
				}
			}),
			passkey({
				rpID: host,
				rpName: 'Crestview Media Team',
				origin: deps.origin,
				authenticatorSelection: { residentKey: 'preferred', userVerification: 'preferred' }
			}),
			// Must stay last (Better Auth warns otherwise).
			...(deps.cookiePlugin ? [deps.cookiePlugin] : [])
		]
	});
}

export type Auth = ReturnType<typeof buildAuth>;
