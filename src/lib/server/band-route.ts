// The one door for every band desk load and action: the capability, then the hub setting
// `bandRota` (off is a plain 404). Layout guards do not cover form actions, so each load AND each
// action calls this itself. It touches no band table (server/band-rota.ts is the only module that
// does); it only asks the switch.
import { env } from 'cloudflare:workers';
import type { Capability } from '#lib/capabilities.js';
import { requireCan } from './guards.js';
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
