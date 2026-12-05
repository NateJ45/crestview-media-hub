// The coordinators' equipment list (gear.manage). Nothing here goes to the Sheet or emails
// anyone. Archive, never delete.
import { env } from 'cloudflare:workers';
import { fail } from '@sveltejs/kit';
import { requireCan } from '#lib/server/guards.js';
import { openFaultCounts } from '#lib/server/faults.js';
import {
	createGear,
	gearPhotos,
	listGearPrivate,
	setGearArchived,
	updateGear
} from '#lib/server/gear.js';
import { listMedia } from '#lib/server/media.js';
import { listPages } from '#lib/server/wiki.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	requireCan(locals, 'gear.manage', url);
	const [items, archived, faults, pages, library] = await Promise.all([
		listGearPrivate(env.DB),
		listGearPrivate(env.DB, { archived: true }),
		openFaultCounts(env.DB),
		listPages(env.DB),
		listMedia(env.DB, { kind: 'image' })
	]);
	return {
		photos: await gearPhotos(env.DB, [...items, ...archived]),
		/** Library pictures to pick a gear photo from (a name and a description, never a person). */
		library: library.slice(0, 200).map((m) => ({ id: m.id, name: m.name, alt: m.alt })),
		items,
		archived,
		faults,
		guides: pages
			.map((p) => ({ slug: p.slug, title: p.title }))
			.sort((a, b) => a.title.localeCompare(b.title))
	};
};

const GONE = 'That item is not there any more. Reload the page.';

export const actions: Actions = {
	save: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'gear.manage', url);
		const f = await request.formData();
		const field = (k: string) => String(f.get(k) ?? '');
		const input = {
			name: field('name'),
			kind: field('kind'),
			job: field('job'),
			room: field('room'),
			purpose: field('purpose'),
			guides: f.getAll('guides').map(String),
			photo: field('photo'),
			installedYear: field('installedYear'),
			state: field('state'),
			notes: field('notes')
		};
		const id = field('id');
		const r = id
			? await updateGear(env.DB, rota, id, input)
			: await createGear(env.DB, rota, input);
		if (r.ok) return { message: id ? `Saved ${input.name}.` : `Added ${input.name}.` };
		if ('missing' in r) return fail(404, { message: GONE });
		return fail(400, { problems: r.problems });
	},
	archive: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'gear.manage', url);
		const id = String((await request.formData()).get('id') ?? '');
		return (await setGearArchived(env.DB, rota, id, true))
			? { message: 'Archived. It is in the Archived view if you need it back.' }
			: fail(404, { message: GONE });
	},
	unarchive: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'gear.manage', url);
		const id = String((await request.formData()).get('id') ?? '');
		return (await setGearArchived(env.DB, rota, id, false))
			? { message: 'Back on the list.' }
			: fail(404, { message: GONE });
	}
};
