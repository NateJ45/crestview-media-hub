// Form actions for /admin/roster and /admin/setup. Layout loads do not guard form actions in
// SvelteKit, so each action checks its capability again before anything reaches the Sheet.
import { fail } from '@sveltejs/kit';
import { mayLead, type Capability } from '#lib/capabilities.js';
import { requireCan } from './guards.js';
import {
	runAddPerson,
	runAddSpecial,
	runPersonEdit,
	runSetupEdit,
	type RosterDeps,
	type RosterOutcome
} from './roster-setup.js';

interface ActionEvent {
	request: Request;
	locals: App.Locals;
	url: URL;
}

type Run = (form: FormData, by: string, deps: RosterDeps) => Promise<RosterOutcome>;

function make(cap: Capability, run: Run, deps: (rota: string) => RosterDeps) {
	return async ({ request, locals, url }: ActionEvent) => {
		const { rota } = requireCan(locals, cap, url);
		const outcome = await run(await request.formData(), rota, deps(rota));
		if (!outcome.ok) {
			const { status, ...data } = outcome;
			return fail(status, data);
		}
		return outcome;
	};
}

/**
 * The AV Roster's person sheet. Roster S "Creative rota" is the Creative desk's
 * (docs/CREATIVE-SPLIT-PLAN.md step 2): a change to it here needs a lead of Creative too.
 */
function avPerson(deps: (rota: string) => RosterDeps) {
	return async ({ request, locals, url }: ActionEvent) => {
		const { rota } = requireCan(locals, 'roster.edit', url);
		const form = await request.formData();
		const changesCreative =
			form.has('creativeRota') &&
			String(form.get('creativeRota') ?? '').trim() !==
				String(form.get('expected_creativeRota') ?? '').trim();
		if (changesCreative && !mayLead(locals, 'creative'))
			return fail(403, {
				message: "The Creative rota is changed on the Creative team's Leaders desk.",
				field: 'creativeRota'
			});
		const outcome = await runPersonEdit(form, rota, deps(rota));
		if (!outcome.ok) {
			const { status, ...data } = outcome;
			return fail(status, data);
		}
		return outcome;
	};
}

export const rosterActions = (deps: (rota: string) => RosterDeps) => ({
	person: avPerson(deps),
	add: make('roster.edit', runAddPerson, deps)
});

export const setupActions = (deps: (rota: string) => RosterDeps) => ({
	setup: make('setup.edit', runSetupEdit, deps),
	special: make('setup.edit', runAddSpecial, deps)
});
