// Who is really pressing, when a guardian looks at a child's hub (docs/GUARDIANS-PLAN.md).
// Every write already names `locals.rota` (the child) as the person; this keeps the guardian
// beside it for the audit log. A per-request AsyncLocalStorage store (`nodejs_als`), never a
// module variable, because Worker requests overlap. Ids only: a rota name or `guardian:<user id>`,
// never an address.
import { AsyncLocalStorage } from 'node:async_hooks';

const store = new AsyncLocalStorage<{ actor: string | null }>();
// Outside a request scope (unit tests only: hooks.server.ts always opens one). Workers do not
// implement `enterWith`, so a request's actor lives in the scope `withActorScope` opens.
let outside: string | null = null;

/** hooks.server.ts wraps every request in this, so each request has its own actor slot. */
export function withActorScope<T>(fn: () => T): T {
	return store.run({ actor: null }, fn);
}

/** hooks.server.ts calls this once per request, after the viewer is known (null = not acting). */
export function setActor(actor: string | null): void {
	const scope = store.getStore();
	if (scope) scope.actor = actor;
	else outside = actor;
}

/** The guardian acting for the person in this request, or null. */
export function currentActor(): string | null {
	const scope = store.getStore();
	return scope ? scope.actor : outside;
}

/** How the actor is written: a team guardian by rota name, an outside guardian by user id. */
export function actorKey(guardian: { rota: string; userId: string } | null): string | null {
	if (!guardian) return null;
	return guardian.rota ? guardian.rota : `guardian:${guardian.userId}`;
}
