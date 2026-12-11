// Better Auth is about 2 MB of the Worker and ran at every cold start, even for a signed-out
// public page. The request hook loads it only when a request carries a sign-in cookie or goes to
// /api/auth (docs/PERFORMANCE.md "Worker startup"). Keep this file free of static imports of
// auth.ts, auth-instance.ts and better-auth, or the cold start gets slow again.
import type { Auth } from './auth.js';

/** Better Auth's own routes (its default base path; auth.ts sets none). */
export function isAuthRoute(pathname: string): boolean {
	return pathname === '/api/auth' || pathname.startsWith('/api/auth/');
}

/** Every Better Auth cookie is named `better-auth.*` (or `__Secure-better-auth.*`). Without one,
 *  nobody is signed in and the session lookup can only answer "no". */
export function hasAuthCookie(headers: Headers): boolean {
	return (headers.get('cookie') ?? '').includes('better-auth.');
}

export async function loadAuth(origin: string): Promise<Auth> {
	const { getAuth } = await import('./auth-instance.js');
	return getAuth(origin);
}
