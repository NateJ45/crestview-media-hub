// The media library: every picture, searchable, with where it is used and whether a photo
// release is on file. Editors, coordinators and admins (media.upload).
import { env } from 'cloudflare:workers';
import { requireCan } from '#lib/server/guards.js';
import {
	isPublicReady,
	listMedia,
	mediaImage,
	mediaUsage,
	type MediaFilter
} from '#lib/server/media.js';
import { photoUsage } from '#lib/content/photos.js';
import type { PageServerLoad } from './$types';

const FILTERS: MediaFilter[] = ['all', 'ready', 'needs-release', 'archived'];

export const load: PageServerLoad = async ({ locals, url }) => {
	requireCan(locals, 'media.upload', url);
	const q = (url.searchParams.get('q') ?? '').slice(0, 80);
	const f = url.searchParams.get('show') as MediaFilter;
	const filter = FILTERS.includes(f) ? f : 'all';
	const [items, usage] = await Promise.all([
		listMedia(env.DB, { q, filter }),
		mediaUsage(env.DB, photoUsage)
	]);
	return {
		q,
		filter,
		items: items.map((m) => ({
			id: m.id,
			image: mediaImage(m),
			caption: m.caption,
			ready: isPublicReady(m),
			archived: m.status === 'archived',
			releaseBy: m.releaseBy,
			usedOn: usage[m.id] ?? [],
			updatedAt: m.updatedAt,
			updatedBy: m.updatedBy
		}))
	};
};
