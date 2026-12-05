// Edit a gallery (leaders, `galleries.manage`): its name and note, who sees it (church staff and
// chosen teams), which library pictures are in it, and links for someone outside the hub.
// Layout guards do not cover form actions, so the load and every action check the capability.
// Pictures are picked only from library items that are ready for public pages (release on file,
// who approved it, described, not held) and are re-checked on every save. Archive, never
// delete; a link is turned off, never removed. The link address is shown once, here, and never
// stored (the salt that signs it is).
import { env } from 'cloudflare:workers';
import { error, fail } from '@sveltejs/kit';
import { DEFAULT_LINK_DAYS, LINK_DAYS, audienceWords, shareHref } from '#lib/galleries.js';
import {
	archiveGallery,
	createLink,
	galleryMediaIds,
	getGallery,
	listLinks,
	pickablePictures,
	revokeLink,
	saveGallery,
	setGalleryPictures,
	toPic,
	unarchiveGallery
} from '#lib/server/galleries.js';
import { requireCan } from '#lib/server/guards.js';
import { publicOrigin } from '#lib/server/origin.js';
import type { Actions, PageServerLoad } from './$types';

async function galleryOr404(locals: App.Locals, url: URL, id: string) {
	const { rota } = requireCan(locals, 'galleries.manage', url);
	const g = await getGallery(env.DB, id);
	if (!g) error(404, 'There is no gallery here.');
	return { g, rota };
}

export const load: PageServerLoad = async ({ locals, url, params }) => {
	const { g } = await galleryOr404(locals, url, params.id);
	const q = (url.searchParams.get('q') ?? '').slice(0, 80);
	const [ids, pickable, links] = await Promise.all([
		galleryMediaIds(env.DB, g.id),
		pickablePictures(env.DB, q),
		listLinks(env.DB, g.id)
	]);
	return {
		gallery: { ...g, audience: audienceWords(g) },
		q,
		/** The ids in the gallery now, in order (some may no longer be ready: they drop on save). */
		picked: ids,
		pickable: pickable.slice(0, 200).map(toPic),
		links,
		linksOn: !!env.LINK_SECRET,
		linkDays: LINK_DAYS,
		defaultDays: DEFAULT_LINK_DAYS
	};
};

export const actions: Actions = {
	save: async ({ request, locals, url, params }) => {
		const { g, rota } = await galleryOr404(locals, url, params.id);
		const f = await request.formData();
		const r = await saveGallery(
			env.DB,
			g.id,
			{
				title: f.get('title'),
				note: f.get('note'),
				shareStaff: f.get('shareStaff') === 'on',
				teams: f.getAll('teams')
			},
			rota
		);
		if (!r.ok) return fail(400, { message: r.message, field: r.field });
		return { message: 'Saved.' };
	},

	pictures: async ({ request, locals, url, params }) => {
		const { g, rota } = await galleryOr404(locals, url, params.id);
		let ids: unknown;
		try {
			ids = JSON.parse(String((await request.formData()).get('ids') ?? '[]'));
		} catch {
			ids = null;
		}
		if (!Array.isArray(ids) || ids.some((i) => typeof i !== 'string'))
			return fail(400, { message: 'The pictures did not arrive. Try again.' });
		const r = await setGalleryPictures(env.DB, g.id, ids as string[], rota);
		if (!r.ok) return fail(400, { message: r.message });
		return {
			message: r.skipped
				? `Saved ${r.added}. ${r.skipped} could not be added because they are not cleared for use right now.`
				: `Saved ${r.added} ${r.added === 1 ? 'picture' : 'pictures'}.`
		};
	},

	archive: async ({ locals, url, params }) => {
		const { g, rota } = await galleryOr404(locals, url, params.id);
		if (!(await archiveGallery(env.DB, g.id, rota)))
			return fail(400, { message: 'That gallery is already put away.' });
		return { message: 'Put away. Its links are off.' };
	},

	unarchive: async ({ locals, url, params }) => {
		const { g, rota } = await galleryOr404(locals, url, params.id);
		if (!(await unarchiveGallery(env.DB, g.id, rota)))
			return fail(400, { message: 'That gallery is not put away.' });
		return { message: 'Brought back.' };
	},

	makeLink: async ({ request, locals, url, params }) => {
		const { g, rota } = await galleryOr404(locals, url, params.id);
		if (!env.LINK_SECRET) return fail(400, { message: 'Links are not switched on yet.' });
		const f = await request.formData();
		const r = await createLink(
			env.DB,
			env.LINK_SECRET,
			g.id,
			{ days: Number(f.get('days')), label: String(f.get('label') ?? '') },
			rota
		);
		if (!r.ok) return fail(400, { message: r.message });
		return {
			message: 'Link made. Copy it now: it is not shown again.',
			link: `${publicOrigin(env, url)}${shareHref(r.token)}`,
			expiresAt: r.expiresAt
		};
	},

	revokeLink: async ({ request, locals, url, params }) => {
		const { g, rota } = await galleryOr404(locals, url, params.id);
		const id = String((await request.formData()).get('link') ?? '');
		if (!(await revokeLink(env.DB, g.id, id, rota)))
			return fail(400, { message: 'That link is already off.' });
		return { message: 'Link turned off.' };
	}
};
