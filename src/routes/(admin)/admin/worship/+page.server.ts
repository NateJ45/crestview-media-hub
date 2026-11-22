// Worship documents: what came in from the planner's Wednesday email over the last five weeks,
// per Sunday. Church staff and the team may read (worship.read); coordinators fix a wrong file
// (worship.manage): archive or bring back, move to another Sunday, service or kind, read again.
// Every action checks the capability itself (layout guards do not cover form actions).
import { env } from 'cloudflare:workers';
import { fail } from '@sveltejs/kit';
import { addDays, todayIso } from '#lib/server/db.js';
import { requireCan } from '#lib/server/guards.js';
import {
	docsSince,
	fileOf,
	moveWorshipDoc,
	rereadWorshipDoc,
	setWorshipStatus
} from '#lib/server/worship-docs.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	requireCan(locals, 'worship.read', url);
	const docs = await docsSince(env.DB, addDays(todayIso(), -35));
	const sundays = [...new Set(docs.map((d) => d.sunday))];
	return {
		sundays: sundays.map((sunday) => ({
			sunday,
			files: docs
				.filter((d) => d.sunday === sunday)
				.map((d) => ({
					...fileOf(d),
					read: d.parsed
						? d.parsed.type === 'order'
							? `${d.parsed.items.length} items read`
							: `${d.parsed.rows.length} rows read`
						: null,
					updatedAt: d.updatedAt,
					updatedBy: d.updatedBy
				}))
		}))
	};
};

const by = (w: ReturnType<typeof requireCan>) => w.rota || w.user.name || 'Coordinator';
const idOf = (f: FormData) => String(f.get('id') ?? '').slice(0, 64);

export const actions: Actions = {
	archive: async ({ locals, url, request }) => {
		const w = requireCan(locals, 'worship.manage', url);
		const ok = await setWorshipStatus(env.DB, idOf(await request.formData()), 'archived', by(w));
		return ok
			? { done: 'Archived. It no longer shows on This Sunday.' }
			: fail(404, { problem: 'That file is not here any more.' });
	},
	unarchive: async ({ locals, url, request }) => {
		const w = requireCan(locals, 'worship.manage', url);
		const ok = await setWorshipStatus(env.DB, idOf(await request.formData()), 'active', by(w));
		return ok
			? { done: 'Back on This Sunday.' }
			: fail(404, { problem: 'That file is not here any more.' });
	},
	move: async ({ locals, url, request }) => {
		const w = requireCan(locals, 'worship.manage', url);
		const f = await request.formData();
		const r = await moveWorshipDoc(
			env.DB,
			env.MEDIA,
			idOf(f),
			{
				sunday: String(f.get('sunday') ?? ''),
				service: String(f.get('service') ?? ''),
				kind: String(f.get('kind') ?? '')
			},
			by(w)
		);
		if (r === 'not_found') return fail(404, { problem: 'That file is not here any more.' });
		if (r === 'invalid')
			return fail(400, { problem: 'Pick a date, a service and what the file is.' });
		return { done: 'Moved.' };
	},
	reread: async ({ locals, url, request }) => {
		const w = requireCan(locals, 'worship.manage', url);
		const r = await rereadWorshipDoc(env.DB, env.MEDIA, idOf(await request.formData()), by(w));
		if (r === 'not_found') return fail(404, { problem: 'That file is not here any more.' });
		if (r === 'missing')
			return fail(409, { problem: 'The stored file is missing. Ask Nathan to import it again.' });
		return { done: 'Read again.' };
	}
};
