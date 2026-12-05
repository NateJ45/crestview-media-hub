// One picture or video in the media library: its words, focal point, trim (pictures) or poster
// (videos), photo release, where it is used, and its history with restore. Every action re-checks media.upload (layout guards do not
// cover form actions).
import { env } from 'cloudflare:workers';
import { error, fail } from '@sveltejs/kit';
import { requireCan } from '#lib/server/guards.js';
import {
	archiveMedia,
	getMedia,
	isPublicReady,
	isVideo,
	listMedia,
	listMediaRevisions,
	MEDIA_PROBLEM_WORDS,
	mediaImage,
	mediaUsage,
	restoreMedia,
	saveMedia,
	setPoster,
	unarchiveMedia,
	videoPoster,
	videoUrl,
	type MediaResult,
	type PosterInput
} from '#lib/server/media.js';
import { photoUsage } from '#lib/content/photos.js';
import { can } from '#lib/capabilities.js';
import { listPeople, todayIso } from '#lib/server/db.js';
import {
	adultAgreed,
	linkPerson,
	mediaHolds,
	mediaPeople,
	unlinkPerson,
	type MinorOutcome
} from '#lib/server/minors.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url, params }) => {
	requireCan(locals, 'media.upload', url);
	const m = await getMedia(env.DB, params.id);
	if (!m) error(404, 'That picture is not in the library.');
	const video = isVideo(m);
	const [revisions, usage, poster, pictures] = await Promise.all([
		listMediaRevisions(env.DB, m.id),
		mediaUsage(env.DB, photoUsage),
		video ? videoPoster(env.DB, m) : null,
		video ? listMedia(env.DB, { kind: 'image' }) : []
	]);
	// Who is in it, and whose permission is missing: names, so minors.read only. Anyone else
	// who edits pictures learns no more than `media.held`.
	const under18 = can(locals.roles, 'minors.read')
		? {
				people: await mediaPeople(env.DB, m, todayIso()),
				holds: (await mediaHolds(env.DB, [m])).get(m.id) ?? [],
				roster: (await listPeople(env.DB)).map((p) => p.rota).sort((a, b) => a.localeCompare(b))
			}
		: null;
	return {
		under18,
		media: m,
		image: video
			? { src: poster?.src ?? '', srcset: '', alt: m.alt, width: m.width, height: m.height }
			: mediaImage(m),
		video: video ? { src: videoUrl(m.id), poster: poster?.src ?? null } : null,
		posterChoices: pictures.map((p) => ({ id: p.id, alt: p.alt })),
		ready: isPublicReady(m),
		usedOn: usage[m.id] ?? [],
		revisions
	};
};

const by = (locals: App.Locals) => locals.rota ?? locals.user?.name ?? 'Unknown';
const num = (v: FormDataEntryValue | null, d: number) => {
	const n = Number(v);
	return v === null || v === '' || !Number.isFinite(n) ? d : n;
};
const answer = (r: MediaResult, saved: string) =>
	r.ok
		? { saved }
		: fail(r.problem === 'conflict' ? 409 : 400, { problem: MEDIA_PROBLEM_WORDS[r.problem] });

const said = (r: MinorOutcome) => (r.ok ? { saved: r.message } : fail(400, { problem: r.message }));

/** Who is in the picture: minors.manage, and the person must be on the Roster. */
async function whoAction(
	locals: App.Locals,
	url: URL,
	request: Request,
	id: string,
	run: typeof linkPerson
) {
	const { rota } = requireCan(locals, 'minors.manage', url);
	const person = String((await request.formData()).get('person') ?? '');
	return said(await run(env.DB, id, person, rota));
}

export const actions: Actions = {
	addPerson: ({ request, locals, url, params }) =>
		whoAction(locals, url, request, params.id, linkPerson),
	removePerson: ({ request, locals, url, params }) =>
		whoAction(locals, url, request, params.id, unlinkPerson),
	adultAgreed: ({ request, locals, url, params }) =>
		whoAction(locals, url, request, params.id, adultAgreed),
	save: async ({ request, locals, url, params }) => {
		requireCan(locals, 'media.upload', url);
		const f = await request.formData();
		// Trim: how much to take off each edge, in percent.
		const left = num(f.get('trimLeft'), 0) / 100;
		const top = num(f.get('trimTop'), 0) / 100;
		const right = num(f.get('trimRight'), 0) / 100;
		const bottom = num(f.get('trimBottom'), 0) / 100;
		const r = await saveMedia(
			env.DB,
			params.id,
			{
				alt: String(f.get('alt') ?? ''),
				caption: String(f.get('caption') ?? ''),
				credit: String(f.get('credit') ?? ''),
				focalX: num(f.get('focalX'), 0.5),
				focalY: num(f.get('focalY'), 0.5),
				crop: { x: left, y: top, w: 1 - left - right, h: 1 - top - bottom },
				releaseOnFile: f.get('release') === 'on',
				releaseBy: String(f.get('releaseBy') ?? '')
			},
			by(locals),
			{
				expectedUpdatedAt: String(f.get('updatedAt') ?? '') || undefined,
				minorsRead: can(locals.roles, 'minors.read')
			}
		);
		return answer(r, 'Saved');
	},
	archive: async ({ locals, url, params }) => {
		requireCan(locals, 'media.upload', url);
		return answer(await archiveMedia(env.DB, params.id, by(locals)), 'Archived');
	},
	unarchive: async ({ locals, url, params }) => {
		requireCan(locals, 'media.upload', url);
		return answer(await unarchiveMedia(env.DB, params.id, by(locals)), 'Back in the library');
	},
	poster: async ({ request, locals, url, params }) => {
		requireCan(locals, 'media.upload', url);
		const f = await request.formData();
		const still = f.get('poster');
		const from = String(f.get('from') ?? '');
		const posterId = String(f.get('posterId') ?? '').trim();
		let poster: PosterInput = null;
		if (from === 'file') {
			if (!(still instanceof File) || !still.size)
				return fail(400, { problem: MEDIA_PROBLEM_WORDS.poster });
			poster = { bytes: new Uint8Array(await still.arrayBuffer()), mime: still.type };
		} else if (from === 'library') {
			if (!posterId) return fail(400, { problem: MEDIA_PROBLEM_WORDS.poster });
			poster = { id: posterId };
		}
		return answer(
			await setPoster(env.DB, env.MEDIA, params.id, poster, by(locals)),
			'Still changed'
		);
	},
	restore: async ({ request, locals, url, params }) => {
		requireCan(locals, 'media.upload', url);
		const id = Number((await request.formData()).get('revision'));
		if (!Number.isInteger(id)) return fail(400, { problem: MEDIA_PROBLEM_WORDS['not-found'] });
		return answer(await restoreMedia(env.DB, params.id, id, by(locals)), 'Restored');
	}
};
