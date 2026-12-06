// Who is really pressing, when a guardian looks at a child's hub (docs/GUARDIANS-PLAN.md).
// Every write already names `locals.rota` (the child) as the person; this keeps the guardian
// beside it for the audit log. A per-request AsyncLocalStorage store (`nodejs_als`), never a
// module variable, because Worker requests overlap. Ids only: a rota name or `guardian:<user id>`,
// never an address.
import { AsyncLocalStorage } from 'node:async_hooks';

const store = new AsyncLocalStorage<{ actor: string | null }>();

/** hooks.server.ts calls this once per request, after the viewer is known (null = not acting). */
export function setActor(actor: string | null): void {
	store.enterWith({ actor });
}

/** The guardian acting for the person in this request, or null. */
export function currentActor(): string | null {
	return store.getStore()?.actor ?? null;
}

/** How the actor is written: a team guardian by rota name, an outside guardian by user id. */
export function actorKey(guardian: { rota: string; userId: string } | null): string | null {
	if (!guardian) return null;
	return guardian.rota ? guardian.rota : `guardian:${guardian.userId}`;
}
