// The "Something's wrong" cards (panic.edit). Archive, never delete.
import { env } from 'cloudflare:workers';
import { fail } from '@sveltejs/kit';
import { requireCan } from '#lib/server/guards.js';
import { listPanicRecords, setPanicArchived } from '#lib/server/panic-cards.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	requireCan(locals, 'panic.edit', url);
	return {
		cards: (await listPanicRecords(env.DB)).map((c) => ({
			slug: c.slug,
			title: c.title,
			job: c.job,
			steps: c.tries.length,
			draft: c.draft,
			archived: c.archived,
			updatedBy: c.updatedBy
		}))
	};
};

const slugOf = async (request: Request) => String((await request.formData()).get('slug') ?? '');
const GONE = 'That card is not there any more. Reload the page.';

export const actions: Actions = {
	archive: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'panic.edit', url);
		return (await setPanicArchived(env.DB, rota, await slugOf(request), true))
			? { message: 'Archived. Operators no longer see it.' }
			: fail(404, { message: GONE });
	},
	unarchive: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'panic.edit', url);
		return (await setPanicArchived(env.DB, rota, await slugOf(request), false))
			? { message: 'Back in use.' }
			: fail(404, { message: GONE });
	}
};
