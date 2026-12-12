// Which of a guardian's linked children have no hub to look at yet (flow audit package 6, AV
// member 3): a child a leader added to the Roster but not to a rota is "Not on rota", and the
// viewer (viewer.ts) falls back to the guardian's own hub for them. The switch shows such a child
// greyed with "Not on a rota yet: a leader adds them" instead of a tap that silently does nothing.
// Names only: the child's own access is read the same way the viewer reads it (accessForChild).
import { accessForChild } from './sign-in-access.js';

export async function waitingChildren(
	db: D1Database,
	children: readonly string[],
	adminEmails: string | undefined
): Promise<string[]> {
	if (!children.length) return [];
	const checked = await Promise.all(
		children.map(async (c) => ({ c, ok: !!(await accessForChild(db, c, adminEmails)) }))
	);
	return checked.filter((x) => !x.ok).map((x) => x.c);
}
