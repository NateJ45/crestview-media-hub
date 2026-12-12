// The one door for every band desk load and action: the capability, then the hub setting
// `bandRota` (off is a plain 404). Layout guards do not cover form actions, so each load AND each
// action calls this itself. It touches no band table (server/band-rota.ts is the only module that
// does); it only asks the switch.
import { env } from 'cloudflare:workers';
import type { Capability } from '#lib/capabilities.js';
import { requireCan } from './guards.js';
import { personKey } from './person-key.js';
import { requireBandOn } from './band-rota.js';

export async function requireBand(
	locals: App.Locals,
	url: URL,
	cap: Extract<Capability, 'band.read' | 'band.manage' | 'band.people' | 'band.enquiries'>
) {
	const who = requireCan(locals, cap, url);
	await requireBandOn(env.DB);
	return who;
}

/** Who a write is by: the person's rota name, else their sign-in name. An id in the audit, never an email. */
export const bandBy = (w: { rota: string | null; user: { name?: string | null } }) =>
	w.rota || w.user.name || 'Leader';

/**
 * The band key of the person signed in: their Roster rota name, else `guest:<sign-in id>` (a worship
 * person off the Roster, `personKey`), the same key the leader's "Add someone who has signed in"
 * stores and the choir reads. The only way a band page or action learns who is acting: never a form
 * field. A guest's `locals.rota` is only their display name (viewer.ts) and could equal a Roster
 * person's, so it is never the key (flow audit 2026-12-11, Worship 1).
 */
export const bandWho = (l: Pick<App.Locals, 'rota' | 'role' | 'user'>): string => personKey(l);
