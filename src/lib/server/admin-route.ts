// Form actions for the coordinator pages. Layout loads do not guard form actions in
// SvelteKit, so every action checks the role again before anything reaches the Sheet.
import { fail } from '@sveltejs/kit';
import { requireRole } from './guards.js';
import { EDIT_KINDS, runEdit, type EditDeps, type EditKind } from './admin-actions.js';

interface ActionEvent {
	request: Request;
	locals: App.Locals;
	url: URL;
}

/** Named actions (`?/slot`, `?/note`, ...) for the given edit kinds. */
export function editActions(
	kinds: readonly EditKind[],
	deps: (rota: string) => EditDeps
): Record<string, (event: ActionEvent) => Promise<unknown>> {
	const out: Record<string, (event: ActionEvent) => Promise<unknown>> = {};
	for (const kind of kinds) {
		if (!EDIT_KINDS.includes(kind)) continue;
		out[kind] = async ({ request, locals, url }) => {
			const { rota } = requireRole(locals, 'coordinator', url);
			const outcome = await runEdit(kind, await request.formData(), rota, deps(rota));
			if (!outcome.ok) {
				const { status, ...data } = outcome;
				return fail(status, data);
			}
			return outcome;
		};
	}
	return out;
}
