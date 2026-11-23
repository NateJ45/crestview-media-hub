// "Signed in on" (/my/settings): the signed-in person's own live sessions, read straight from
// Better Auth's session table (its listSessions endpoint wants a session under a day old).
// Only a device name and dates leave the server: never the token or the network address.
// Signing the others out goes through Better Auth (revokeOtherSessions) in the page action.
import { deviceName } from '#lib/devices.js';

export interface Device {
	id: string;
	name: string;
	/** ISO: when this device signed in, and when it was last used. */
	since: string;
	lastSeen: string;
	current: boolean;
}

const iso = (v: unknown): string => {
	const d = new Date(typeof v === 'number' || /^\d+$/.test(String(v)) ? Number(v) : String(v));
	return Number.isNaN(d.getTime()) ? '' : d.toISOString();
};

export async function listDevices(
	db: D1Database,
	userId: string,
	currentId: string | null,
	now = new Date()
): Promise<Device[]> {
	const { results } = await db
		.prepare(
			`SELECT id, userAgent, createdAt, updatedAt, expiresAt FROM "session" WHERE userId = ?`
		)
		.bind(userId)
		.all<{
			id: string;
			userAgent: string | null;
			createdAt: unknown;
			updatedAt: unknown;
			expiresAt: unknown;
		}>();
	return results
		.filter((r) => {
			const end = iso(r.expiresAt);
			return !end || end > now.toISOString();
		})
		.map((r) => ({
			id: r.id,
			name: deviceName(r.userAgent),
			since: iso(r.createdAt),
			lastSeen: iso(r.updatedAt) || iso(r.createdAt),
			current: r.id === currentId
		}))
		.sort((a, b) => Number(b.current) - Number(a.current) || b.lastSeen.localeCompare(a.lastSeen));
}
