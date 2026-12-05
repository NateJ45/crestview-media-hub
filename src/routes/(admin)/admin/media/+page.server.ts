// The media library: every picture and video, searchable, with where it is used and whether a
// photo release is on file. Editors, coordinators and admins (media.upload).
import { env } from 'cloudflare:workers';
import { fail } from '@sveltejs/kit';
import { requireCan } from '#lib/server/guards.js';
import { shootChoices } from '#lib/server/shoot-pipeline.js';
import { todayIso } from '#lib/server/db.js';
import {
	archiveManyMedia,
	inBatch,
	inUploadBatch,
	isPublicReady,
	isVideo,
	listMedia,
	MEDIA_PROBLEM_WORDS,
	mediaImage,
	mediaUsage,
	releaseManyWords,
	setReleaseMany,
	unarchiveManyMedia,
	videoPoster,
	videoUrl,
	type Media,
	type MediaFilter
} from '#lib/server/media.js';
import { photoUsage } from '#lib/content/photos.js';
import type { Actions, PageServerLoad } from './$types';

const FILTERS: MediaFilter[] = ['all', 'ready', 'needs-release', 'needs-details', 'archived'];

/** The tile picture: a picture's own web size, or a video's poster (empty when it has none). */
async function tileOf(m: Media) {
	if (!isVideo(m)) return { image: mediaImage(m), video: undefined };
	const poster = await videoPoster(env.DB, m);
	return {
		image: {
			src: poster?.src ?? '',
			srcset: '',
			alt: m.alt,
			width: m.width,
			height: m.height,
			objectPosition: `${Math.round(m.focalX * 100)}% ${Math.round(m.focalY * 100)}%`
		},
		video: { src: videoUrl(m.id), poster: poster?.src ?? null }
	};
}

const by = (locals: App.Locals) => locals.rota ?? locals.user?.name ?? 'Unknown';
/** The most pictures one bulk action takes (a page of the grid is far fewer). */
const MAX_PICKED = 200;
/** The ids a bulk form names (`id`, repeated), cleaned. */
const idsOf = (f: FormData) =>
	[
		...new Set(
			f
				.getAll('id')
				.map((v) => String(v).trim())
				.filter(Boolean)
		)
	].slice(0, MAX_PICKED);

export const load: PageServerLoad = async ({ locals, url }) => {
	requireCan(locals, 'media.upload', url);
	const q = (url.searchParams.get('q') ?? '').slice(0, 80);
	const f = url.searchParams.get('show') as MediaFilter;
	const filter = FILTERS.includes(f) ? f : 'all';
	// ?batch=today: only what this person added today (the upload batch rule in server/media.ts).
	const today = todayIso();
	const batch = url.searchParams.get('batch') === 'today';
	const [all, usage, active, archived, shoots] = await Promise.all([
		listMedia(env.DB, { q, filter }),
		mediaUsage(env.DB, photoUsage),
		// The whole library, for the number on each filter and the poster choices.
		listMedia(env.DB),
		listMedia(env.DB, { filter: 'archived' }),
		// "From which shoot?" in Add many at once: recent shoots, default the person's latest claim.
		shootChoices(env.DB, locals.rota ?? null, today)
	]);
	const items = batch ? inBatch(all, by(locals), today) : all;
	const noRelease = (m: Media) => !m.releaseOnFile || !m.releaseBy;
	return {
		// How many each filter holds (the whole library, whatever is typed in the search).
		counts: {
			all: active.length,
			ready: active.filter(isPublicReady).length,
			'needs-release': active.filter(noRelease).length,
			'needs-details': active.filter((m) => !m.alt.trim() || noRelease(m)).length,
			archived: archived.length
		} satisfies Record<MediaFilter, number>,
		q,
		filter,
		batch,
		shoots,
		// Pictures a new video may use as its poster.
		posterChoices: active
			.filter((m) => !isVideo(m))
			.map((m) => ({ id: m.id, alt: m.alt, src: mediaImage(m).src })),
		items: await Promise.all(
			items.map(async (m) => ({
				id: m.id,
				kind: m.kind,
				duration: m.duration,
				...(await tileOf(m)),
				caption: m.caption,
				ready: isPublicReady(m),
				// Added by this person today: the pictures "Set release and approver" may change together.
				inBatch: inUploadBatch(m, by(locals), today),
				// No description yet (a bulk upload): the chip says "Needs details".
				noAlt: !m.alt.trim(),
				// Released, but waiting on a coordinator (never says for whom).
				held: m.held && m.releaseOnFile,
				archived: m.status === 'archived',
				releaseBy: m.releaseBy,
				usedOn: usage[m.id] ?? [],
				updatedAt: m.updatedAt,
				updatedBy: m.updatedBy
			}))
		)
	};
};

export const actions: Actions = {
	/** Archive several: each through archiveMedia (its own revision), nothing deleted. */
	archiveMany: async ({ request, locals, url }) => {
		requireCan(locals, 'media.upload', url);
		const ids = idsOf(await request.formData());
		if (!ids.length) return fail(400, { problem: 'Pick at least one picture.' });
		const r = await archiveManyMedia(env.DB, ids, by(locals));
		return { archived: r.archived };
	},
	/** Undo of archiveMany: each one back through unarchiveMedia. */
	unarchiveMany: async ({ request, locals, url }) => {
		requireCan(locals, 'media.upload', url);
		const ids = idsOf(await request.formData());
		if (!ids.length) return fail(400, { problem: 'Pick at least one picture.' });
		return { restored: await unarchiveManyMedia(env.DB, ids, by(locals)) };
	},
	/** The release tick and approver for pictures of one upload batch, held ones skipped. */
	setRelease: async ({ request, locals, url }) => {
		requireCan(locals, 'media.upload', url);
		const f = await request.formData();
		const ids = idsOf(f);
		if (!ids.length) return fail(400, { problem: 'Pick at least one picture.' });
		const r = await setReleaseMany(env.DB, ids, String(f.get('releaseBy') ?? ''), by(locals));
		if (!r.ok) return fail(400, { problem: MEDIA_PROBLEM_WORDS[r.problem] });
		return { released: releaseManyWords(r), set: r.set, held: r.held };
	}
};
