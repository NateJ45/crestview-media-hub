// Form actions for the coordinator pages. Layout loads do not guard form actions in
// SvelteKit, so every action checks the role again before anything reaches the Sheet.
// Each Leaders desk writes only its own team's cells (docs/CREATIVE-SPLIT-PLAN.md step 2): the AV
// desk the six service jobs, Standby, Learning, Away, the note and the four AV training jobs; the
// Creative desk Photo and Video and their training marks. Checked per cell on the server.
import { fail } from '@sveltejs/kit';
import type { Capability, LeaderTeam } from '#lib/capabilities.js';
import { jobTeam, slotTeam } from '#lib/rota-teams.js';
import { isDesk, UnknownTeamError, type SeatTeam } from '#lib/team-pick.js';
import { requireCan, requireLead } from './guards.js';
import { EDIT_KINDS, parseEdit, runEdit, type EditDeps, type EditKind } from './admin-actions.js';
import { sheetByFor } from './sheet-by.js';
import { personKey } from './person-key.js';
import { seatTold } from './told.js';

interface ActionEvent {
	request: Request;
	locals: App.Locals;
	url: URL;
}

/** The words when a desk is asked to change another team's cell. */
export const OTHER_DESK =
	"That job belongs to the other team's Leaders desk, so nothing was changed.";
/** The words when there is no AV leader (Setup C10) name to carry a Creative write (sheet-by.ts). */
export const NO_SHEET_BY =
	'No AV leaders are named yet, so this change cannot be made. Ask an admin to add one on Roles.';

/**
 * The desk's guard: AV pages as before (`requireCan`, no team), another desk through `requireLead`.
 * `rota` is who the write is by: a Creative lead off the Roster (set on Roles) has no rota name,
 * so their person key stands in (audit rows, "asked by").
 */
export function requireDesk(
	locals: App.Locals,
	desk: LeaderTeam,
	url: URL,
	capability: Capability
) {
	if (desk === 'av') return requireCan(locals, capability, url);
	const w = requireLead(locals, desk, url, capability);
	return { ...w, rota: w.rota || personKey(locals) };
}

/** The team whose desk owns the cell a form names, or null when the form names no team's cell. */
export function cellTeam(kind: EditKind, f: FormData): LeaderTeam | null {
	try {
		// A job of a team added in the hub is on neither desk (its own page: team-seats.ts).
		const team = cellDesk(kind, f);
		return isDesk(team) ? team : null;
	} catch (e) {
		if (e instanceof UnknownTeamError) return null;
		throw e;
	}
}

function cellDesk(kind: EditKind, f: FormData): SeatTeam {
	if (kind === 'slot') return slotTeam(String(f.get('slot') ?? ''));
	if (kind === 'training') return jobTeam(String(f.get('job') ?? ''));
	if (kind === 'seat') return jobTeam(String(f.get('seat') ?? '').split(' ')[1] ?? '');
	// Standby, Learning, Away, the note and the Draft Rota are AV Schedule cells.
	return 'av';
}

/**
 * The deps for a desk's write: a Creative write goes to the Sheet under a Setup C10 name
 * (sheet-by.ts), the audit row keeping the person. Null when the Sheet names nobody.
 */
export async function deskDeps(
	desk: LeaderTeam,
	rota: string,
	deps: (rota: string) => EditDeps
): Promise<EditDeps | null> {
	const base = deps(rota);
	if (desk === 'av') return base;
	const sheetBy = await sheetByFor(base.db, rota);
	return sheetBy ? { ...base, sheetBy } : null;
}

/** Named actions (`?/slot`, `?/note`, ...) for the given edit kinds, on one Leaders desk. */
export function editActions(
	kinds: readonly EditKind[],
	deps: (rota: string) => EditDeps,
	desk: LeaderTeam = 'av'
): Record<string, (event: ActionEvent) => Promise<unknown>> {
	const out: Record<string, (event: ActionEvent) => Promise<unknown>> = {};
	for (const kind of kinds) {
		if (!EDIT_KINDS.includes(kind)) continue;
		out[kind] = async ({ request, locals, url }) => {
			const { rota } = requireDesk(locals, desk, url, 'rota.edit');
			const form = await request.formData();
			const value = String(form.get('value') ?? '');
			const { key } = parseEdit(kind, form, rota);
			if (cellTeam(kind, form) !== desk) return fail(403, { key, value, message: OTHER_DESK });
			const d = await deskDeps(desk, rota, deps);
			if (!d) return fail(409, { key, value, message: NO_SHEET_BY });
			const outcome = await runEdit(kind, form, rota, d);
			if (!outcome.ok) {
				const { status, ...data } = outcome;
				return fail(status, data);
			}
			if (kind !== 'slot') return outcome;
			const field = (k: string) => String(form.get(k) ?? '');
			const told = await seatTold(d, rota, {
				id: field('id'),
				slot: field('slot'),
				was: field('expected'),
				now: value
			});
			return { ...outcome, told };
		};
	}
	return out;
}
