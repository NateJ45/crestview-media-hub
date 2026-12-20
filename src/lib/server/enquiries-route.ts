// Sign-ups: one leaders' page, /admin/enquiries, with up to three parts (step 11, part 2). Each part
// is the old page it came from and asks that page's own capability:
//   - AV and Creative: the "Try a Sunday" board (`enquiries.read`, the desk picked by the workspace or `?team=`);
//   - Band and choir: the worship board with "Bring them in" (`band.enquiries`; it was /admin/worship/band/enquiries);
//   - First eight weeks: new people and their path (`newcomers.manage`; it was /admin/new-people, read only).
// A part the person may not open is left out of the page data here, never hidden on screen, and its
// actions refuse them (layout loads do not guard form actions). A move writes D1 and the audit log and
// emails nobody. The old addresses keep exporting their own actions from this module, because a tab
// left open on the old build still posts to them.
import { env } from 'cloudflare:workers';
import { error, fail, type RequestEvent } from '@sveltejs/kit';
import { can, type AnyRole } from '#lib/capabilities.js';
import { flagsWithDesk } from '#lib/admin-nav.js';
import { bringIn } from '#lib/server/bring-in.js';
import { todayIso } from '#lib/server/db.js';
import {
	boardDesk,
	enquiryBoard,
	enquiryDesks,
	moveOnDesk,
	moveOnDesks
} from '#lib/server/enquiry-board.js';
import { requireCan } from '#lib/server/guards.js';
import { newPeople } from '#lib/server/newcomer.js';
import { personKey } from '#lib/server/person-key.js';

/** Which parts of the Sign-ups page a person may open: one capability each, as on the old pages. */
export function signupParts(roles: readonly AnyRole[]) {
	return {
		// Asked per team: someone who leads only Creative has Creative's board (CREATIVE-SPLIT-PLAN.md
		// decisions 12 and 15), and a check that names no team means AV.
		av: enquiryDesks(roles).length > 0,
		band: can(roles, 'band.enquiries'),
		weeks: can(roles, 'newcomers.manage')
	};
}
export type SignupParts = ReturnType<typeof signupParts>;
export type SignupBoard = Awaited<ReturnType<typeof enquiryBoard>>;

/**
 * The page's load. Open to anyone with one of the three capabilities, each part only for its own.
 * Top-level `desk`, `firstSunday`, `emailOn` and `enquiries` are the AV and Creative board exactly as
 * before (present only with `enquiries.read`); `band` and `weeks` are new and only present with theirs.
 */
export async function signupsLoad({
	locals,
	url,
	parent
}: Pick<RequestEvent, 'locals' | 'url'> & { parent: () => Promise<unknown> }) {
	const parts = signupParts(locals.roles);
	// Nothing at all: the same refusal the old page gave.
	if (!parts.av && !parts.band && !parts.weeks) requireCan(locals, 'enquiries.read', url);
	let desk: ReturnType<typeof boardDesk> = null;
	if (parts.av) {
		const workspace = flagsWithDesk(
			locals.roles,
			url.pathname,
			(await parent()) as Parameters<typeof flagsWithDesk>[2]
		).team;
		desk = boardDesk(locals.roles, url.searchParams.get('team'), workspace);
		if (!desk) error(404, 'Not found');
	}
	// The parts start together (docs/PERFORMANCE.md "Leaders area"); each only for who may have it.
	const [av, band, weeks] = await Promise.all([
		desk ? enquiryBoard(locals, desk) : null,
		parts.band ? enquiryBoard(locals, 'band') : null,
		parts.weeks ? newPeople(env.DB, todayIso()).then((people) => ({ people })) : null
	]);
	return {
		parts,
		...(av ?? {}),
		...(band ? { band } : {}),
		...(weeks ? { weeks } : {})
	};
}

/** The name a card is moved under: a lead off the Roster has no rota name, so their person key. */
const by = (locals: App.Locals) => locals.rota || personKey(locals);

/** The AV and Creative board's move (`?/move`): the desks this person may read. */
export async function avMove({ request, locals, url }: RequestEvent) {
	const desks = enquiryDesks(locals.roles);
	if (!desks.length) requireCan(locals, 'enquiries.read', url);
	const r = await moveOnDesks(desks, await request.formData(), by(locals));
	return r.ok ? { ok: true } : fail(r.status, { message: r.message });
}

/** The worship board's move, checked against the band desk only. */
export async function bandMove({ request, locals, url }: RequestEvent) {
	const w = requireCan(locals, 'band.enquiries', url);
	const r = await moveOnDesk('band', await request.formData(), w.rota || personKey(locals));
	return r.ok ? { ok: true } : fail(r.status, { message: r.message });
}

/**
 * "Bring them in" on a Joined card: the worship role now, the band or choir place now or at their
 * first sign-in. bring-in.ts checks every capability again.
 */
export async function bandBringIn({ request, locals, url }: RequestEvent) {
	const w = requireCan(locals, 'band.enquiries', url);
	const f = await request.formData();
	const r = await bringIn(
		env.DB,
		{ rota: w.rota || personKey(locals), roles: locals.roles, by: w.rota || personKey(locals) },
		{ id: f.get('id'), email: f.get('email') },
		env.BETTER_AUTH_SECRET ?? ''
	);
	return r.ok
		? { ok: true, message: r.message }
		: fail(r.status, { message: r.message, field: r.field });
}

/** The page's actions: the AV move keeps its old name; the worship ones are named for the board. */
export const signupsActions = { move: avMove, bandMove, bringIn: bandBringIn };

/** What /admin/worship/band/enquiries exported: its own names, for a tab left open on the old build. */
export const bandEnquiriesActions = { move: bandMove, bringIn: bandBringIn };
