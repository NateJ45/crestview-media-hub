// Form actions for /admin/roster and /admin/setup. Layout loads do not guard form actions in
// SvelteKit, so each action checks its capability again before anything reaches the Sheet.
import { fail } from '@sveltejs/kit';
import type { Capability } from '#lib/capabilities.js';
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

export const rosterActions = (deps: (rota: string) => RosterDeps) => ({
	person: make('roster.edit', runPersonEdit, deps),
	add: make('roster.edit', runAddPerson, deps)
});

export const setupActions = (deps: (rota: string) => RosterDeps) => ({
	setup: make('setup.edit', runSetupEdit, deps),
	special: make('setup.edit', runAddSpecial, deps)
});
