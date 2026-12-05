// How many screens may keep a socket open (docs/REFERENCE.md "Realtime sidecar"). /ws has no sign-in, so
// the room caps sockets in total and per network before it accepts one. A busy church network
// on a Sunday (many phones behind one address) stays well inside the per-network cap; the total
// stays far under the runtime's own limit, so the pull alarm and broadcasts are never starved.

/** Open sockets the room accepts in total. */
export const MAX_SOCKETS = 2000;
/** Open sockets one network address may hold. */
export const MAX_SOCKETS_PER_IP = 60;

/** May one more socket in, given the room's open sockets and those from this network? */
export function admit(total: number, fromIp: number): boolean {
	return total < MAX_SOCKETS && fromIp < MAX_SOCKETS_PER_IP;
}

/** The socket tag for a network: a short hash, so the address itself is never kept. */
export async function ipTag(ip: string | null): Promise<string> {
	if (!ip) return 'ip:unknown';
	const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`ws:${ip}`));
	const hex = [...new Uint8Array(d).slice(0, 8)].map((b) => b.toString(16).padStart(2, '0'));
	return `ip:${hex.join('')}`;
}
