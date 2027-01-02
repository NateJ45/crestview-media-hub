// Sign-ups: one leaders' page, /admin/enquiries. One list of everybody who signed up for a team this
// person answers for (2027-01-02), and beside it the first eight weeks. Each part asks its own capability:
//   - AV's and Creative's sign-ups: `enquiries.read`, asked for each team by name;
//   - the band's and the choir's, with "Add to the band": `band.enquiries`;
//   - First eight weeks: new people and their path (`newcomers.manage`).
// A sign-up the person may not read is left out of the page data here, never hidden on screen: they are
// told only how many wait on another team, and who answers those. The actions refuse them too (layout
// loads do not guard form actions). A move writes D1 and the audit log and emails nobody. The old
// addresses keep exporting their own actions from this module, because a tab left open on the old build
// still posts to them.
import { env } from 'cloudflare:workers';
import { error, fail, type RequestEvent } from '@sveltejs/kit';
import { can, type AnyRole } from '#lib/capabilities.js';
import { bringIn } from '#lib/server/bring-in.js';
import { todayIso } from '#lib/server/db.js';
import {
	answerDesks,
	enquiryDesks,
	moveOnDesk,
	moveOnDesks,
	signupDesks,
	signupList,
	waitingElsewhere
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
export type SignupRows = Awaited<ReturnType<typeof signupList>>['signups'];

/**
 * The page's load. Open to anyone with one of the three capabilities, each part only for its own. The
 * address picks nothing here: an old link's `?team=` and `?view=` are read in the page (viewParam).
 */
export async function signupsLoad({ locals, url }: Pick<RequestEvent, 'locals' | 'url'>) {
	const parts = signupParts(locals.roles);
	// Nothing at all: the same refusal the old page gave.
	if (!parts.av && !parts.band && !parts.weeks) requireCan(locals, 'enquiries.read', url);
	const desks = signupDesks(locals.roles);
	// The parts start together (docs/PERFORMANCE.md "Leaders area"); each only for who may have it.
	const [list, others, weeks] = await Promise.all([
		signupList(locals, desks),
		waitingElsewhere(desks),
		parts.weeks ? newPeople(env.DB, todayIso()).then((people) => ({ people })) : null
	]);
	return {
		parts,
		...list,
		/** How many wait on teams this person does not read, for "1 for Worship is with Jordan." */
		others,
		...(weeks ? { weeks } : {})
	};
}

/** The name a card is moved under: a lead off the Roster has no rota name, so their person key. */
const by = (locals: App.Locals) => locals.rota || personKey(locals);

/** The list's move (`?/move`): any sign-up for a team this person leads, never one they only read. */
export async function signupMove({ request, locals, url }: RequestEvent) {
	const desks = answerDesks(locals.roles);
	if (!desks.length) {
		requireCan(locals, 'enquiries.read', url);
		error(403, 'You can see this but not change it. Ask a leader.');
	}
	const r = await moveOnDesks(desks, await request.formData(), by(locals));
	return r.ok ? { ok: true } : fail(r.status, { message: r.message });
}

/** The band's own move, for a tab left open on the old build: checked against the band desk only. */
export async function bandMove({ request, locals, url }: RequestEvent) {
	const w = requireCan(locals, 'band.enquiries', url);
	const r = await moveOnDesk('band', await request.formData(), w.rota || personKey(locals));
	return r.ok ? { ok: true } : fail(r.status, { message: r.message });
}

/**
 * "Add to the band" (or the choir): the worship role now, the place now or at their first sign-in, and
 * the sign-up says Joined. bring-in.ts checks every capability again.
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

/** The page's actions. */
export const signupsActions = { move: signupMove, bandMove, bringIn: bandBringIn };

/** What /admin/worship/band/enquiries exported: its own names, for a tab left open on the old build. */
export const bandEnquiriesActions = { move: bandMove, bringIn: bandBringIn };
