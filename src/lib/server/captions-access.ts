// Who may read the caption feed and its two views (docs/CAPTIONS-PLAN.md "Who may watch").
// Signed in with live.follow, or a link token of the right kind. Reads only, writes nothing.
import { can } from '#lib/capabilities.js';
import type { LinkKind } from '#lib/captions.js';
import { verifyLink } from './captions.js';

export async function mayWatch(
	db: D1Database,
	secret: string | undefined,
	locals: { roles: Parameters<typeof can>[0] },
	token: string | null,
	kinds: readonly LinkKind[]
): Promise<boolean> {
	if (can(locals.roles, 'live.follow')) return true;
	if (!token) return false;
	const kind = await verifyLink(db, secret, token);
	return !!kind && kinds.includes(kind);
}
