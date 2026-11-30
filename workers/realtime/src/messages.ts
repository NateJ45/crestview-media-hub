// What the sidecar will put on the wire for Live Sunday mode, kept pure so the hub's tests can
// check it (src/lib/live-message.spec.ts). /ws has no sign-in: the message is a counter and
// nothing else, whatever the caller of POST /live sends.

/** The frame for a valid {rev}, else null. */
export function liveMessage(body: unknown): string | null {
	const rev = (body as { rev?: unknown } | null)?.rev;
	if (typeof rev !== 'number' || !Number.isSafeInteger(rev) || rev < 0) return null;
	return JSON.stringify({ type: 'live', rev });
}
