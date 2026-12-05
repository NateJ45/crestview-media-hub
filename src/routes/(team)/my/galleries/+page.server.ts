// Galleries shared with you (docs/REFERENCE.md "Galleries"): the ones church staff or your team may open,
// each with its first picture. Leaders (`galleries.manage`) also see every gallery, an audience
// line and "New gallery". Which ones a person sees is `mayViewGallery`, never a role compare.
import { env } from 'cloudflare:workers';
import { fail, redirect } from '@sveltejs/kit';
import { can } from '#lib/capabilities.js';
import { audienceWords, mayViewGallery } from '#lib/galleries.js';
import { coverPics, createGallery, listGalleries } from '#lib/server/galleries.js';
import { requireCan } from '#lib/server/guards.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	requireCan(locals, 'galleries.read', url);
	const mayManage = can(locals.roles, 'galleries.manage');
	const all = (await listGalleries(env.DB)).filter((g) => mayViewGallery(locals.roles, g));
	const covers = await coverPics(
		env.DB,
		all.map((g) => g.id)
	);
	return {
		mayManage,
		galleries: all.map((g) => ({
			id: g.id,
			title: g.title,
			note: g.note,
			archived: g.status === 'archived',
			pictures: g.pictures,
			cover: covers.get(g.id) ?? null,
			// The audience line is for leaders: other people just open what is shared with them.
			audience: mayManage ? audienceWords(g) : null
		}))
	};
};

export const actions: Actions = {
	create: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'galleries.manage', url);
		const f = await request.formData();
		const r = await createGallery(env.DB, { title: f.get('title') }, rota);
		if (!r.ok) return fail(400, { message: r.message });
		redirect(303, `/my/galleries/${r.gallery.id}/edit`);
	}
};
