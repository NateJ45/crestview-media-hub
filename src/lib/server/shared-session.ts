// The shared-computer session rules, kept apart from auth.ts so the request hook can read them
// without loading Better Auth (docs/PERFORMANCE.md "Worker startup").

/** "This is a shared computer": the session ends when the browser closes, or after 12 hours. */
export const SHARED_SECONDS = 60 * 60 * 12;

/** True when a session row was made with "This is a shared computer" ticked. */
export function isSharedSession(session: unknown): boolean {
	return Boolean((session as { shared?: unknown } | null)?.shared);
}
