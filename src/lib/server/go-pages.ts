// What every /go page does first: check the token, load the row, apply the "still holds a
// job and not in the past" rule, and say in words what is different when it fails.
import type { Service } from '#lib/rota-types.js';
import { getService, todayIso } from './db.js';
import { checkRow, verifyToken, type GoEnv, type GoKind, type GoPayload } from './go-links.js';
import { rowNow } from './team-actions.js';

export type Viewer = 'same' | 'other' | 'none';

export type Opened =
	| { state: 'expired'; viewer: Viewer }
	| { state: 'gone'; viewer: Viewer; words: string }
	| { state: 'ok'; viewer: Viewer; p: GoPayload; service: Service; today: string };

export interface GoDeps {
	env: GoEnv & { DB: D1Database };
	/** locals.rota: the signed-in person's rota name, or null. */
	rota: string | null;
	now?: number;
}

/** Open a link: expired and tampered links are the same page ("run out"); never an error. */
export async function openGo(d: GoDeps, kind: GoKind, token: string): Promise<Opened> {
	const now = d.now ?? Date.now();
	const v = await verifyToken(d.env.LINK_SECRET, kind, token, now);
	if (!v.ok) {
		return { state: 'expired', viewer: d.rota ? 'other' : 'none' };
	}
	const p = v.payload;
	const viewer: Viewer = d.rota ? (d.rota === p.person ? 'same' : 'other') : 'none';
	const today = todayIso(new Date(now));
	const row = await getService(d.env.DB, p.service);
	const c = checkRow(kind, row, p.person, today);
	if (!c.ok) {
		const words =
			c.reason === 'past'
				? 'That service has already happened.'
				: await rowNow(d.env.DB, p.service, p.person);
		return { state: 'gone', viewer, words };
	}
	return { state: 'ok', viewer, p, service: c.service, today };
}
