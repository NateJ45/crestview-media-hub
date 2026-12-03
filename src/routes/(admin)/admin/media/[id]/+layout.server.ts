// The list pane beside one picture or video (ui/ListPane): the rest of the library, with
// "Needs details" on bulk uploads still waiting for a description, so they can be filled in one
// after another. Videos show no picture here (their poster is a second lookup). Never reads
// params, so moving between items does not run it again. Layout guards do not cover loads:
// this checks 'media.upload' itself.
import { env } from 'cloudflare:workers';
import { requireCan } from '#lib/server/guards.js';
import { todayIso } from '#lib/server/db.js';
import { inUploadBatch, isPublicReady, isVideo, listMedia, mediaImage } from '#lib/server/media.js';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = async ({ locals, url }) => {
	requireCan(locals, 'media.upload', url);
	const items = await listMedia(env.DB);
	// The upload batch (server/media.ts): what this person added today. Carried as a tag so "Save and
	// next" can stay inside it when the address says ?batch=today.
	const me = locals.rota ?? locals.user?.name ?? 'Unknown';
	const today = todayIso();
	return {
		pane: items.map((m) => {
			const video = isVideo(m);
			const needs = !m.alt.trim();
			const ready = isPublicReady(m);
			return {
				tags: [
					needs ? 'needs' : '',
					ready ? '' : 'private',
					inUploadBatch(m, me, today) ? 'batch' : ''
				].filter(Boolean),
				key: m.id,
				href: `/admin/media/${m.id}`,
				title: m.caption.trim() || m.alt.trim() || (video ? 'A video' : 'A picture'),
				meta: video ? 'Video' : undefined,
				thumb: video ? undefined : mediaImage(m).src,
				badge: !m.alt.trim()
					? ({ label: 'Needs details', tone: 'warn' } as const)
					: isPublicReady(m)
						? undefined
						: ({ label: 'Not public', tone: 'neutral' } as const)
			};
		})
	};
};
