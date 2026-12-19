// The leaders' list of "Something's wrong" cards (step 11, part 3): a view of the help page,
// `/my/help?view=manage`, for `panic.edit` (it was /admin/panic). The list is left out of the page
// data for anyone without that capability and both actions ask for it again (layout loads do not
// guard form actions). Archive, never delete. The card editor stays at /admin/panic/<slug>. The old
// address keeps exporting the same actions, because a tab left open on the old build still posts there.
import { env } from 'cloudflare:workers';
import { fail, type RequestEvent } from '@sveltejs/kit';
import { can, type AnyRole } from '#lib/capabilities.js';
import { requireCan } from '#lib/server/guards.js';
import { listPanicRecords, setPanicArchived } from '#lib/server/panic-cards.js';

/** Whether this address asks for the cards list: `?view=manage`, and only for `panic.edit`. */
export const wantsCards = (roles: readonly AnyRole[], url: URL): boolean =>
	url.searchParams.get('view') === 'manage' && can(roles, 'panic.edit');

/** Every card, archived ones too, with what the list shows. */
export async function panicListLoad() {
	return (await listPanicRecords(env.DB)).map((c) => ({
		slug: c.slug,
		title: c.title,
		job: c.job,
		steps: c.tries.length,
		draft: c.draft,
		archived: c.archived,
		updatedBy: c.updatedBy
	}));
}

const slugOf = async (request: Request) => String((await request.formData()).get('slug') ?? '');
const GONE = 'That card is not there any more. Reload the page.';

export async function archiveCard({ request, locals, url }: RequestEvent) {
	const { rota } = requireCan(locals, 'panic.edit', url);
	return (await setPanicArchived(env.DB, rota, await slugOf(request), true))
		? { message: 'Archived. Operators no longer see it.' }
		: fail(404, { message: GONE });
}

export async function unarchiveCard({ request, locals, url }: RequestEvent) {
	const { rota } = requireCan(locals, 'panic.edit', url);
	return (await setPanicArchived(env.DB, rota, await slugOf(request), false))
		? { message: 'Back in use.' }
		: fail(404, { message: GONE });
}

/** The actions of the help page and of the old address: the same two, under the same names. */
export const panicListActions = { archive: archiveCard, unarchive: unarchiveCard };
