// One public page's editor (/admin/pages/home). Layout guards do not cover form actions, so
// every action checks 'pages.edit' again, and publishing (now or later) also needs
// 'pages.publish', plus 'pages.publish.home' for the home page. Saving changes only the
// working copy; visitors see it once it is published. Every save is checked with
// validatePageMeta first, and the problems come back next to their fields.
// Archive, never delete: nothing here removes a page or a revision.
import { env } from 'cloudflare:workers';
import { error, fail, redirect } from '@sveltejs/kit';
import { can } from '#lib/capabilities.js';
import { withFrom } from '#lib/back-link.js';
import { fieldProblems, mediaRefs, photoRefs, videoRefs } from '#lib/blocks/edit.js';
import { wordsHome } from '#lib/blocks/find.js';
import { knownPhotoIds, resolvePhoto } from '#lib/blocks/photos.js';
import type { PageMeta } from '#lib/blocks/types.js';
import { validatePageMeta } from '#lib/blocks/validate.js';
import { defaultPage, isPageSlug, PAGE_INFO, type PageSlug } from '#lib/content/pages/index.js';
import { photoSrc } from '#lib/content/photos.js';
import { audit } from '#lib/server/db.js';
import {
	createDocument,
	DOC_LIMITS,
	DOC_PROBLEM_WORDS,
	getBySlug,
	listRevisions,
	publish,
	restore,
	saveDraft,
	type Doc
} from '#lib/server/documents.js';
import { requireCan } from '#lib/server/guards.js';
import { withJobWording } from '#lib/server/job-wording.js';
import { videoChoices, type VideoChoice } from '#lib/server/page-video-choices.js';
import { isPublicReady, listMedia, mediaImage } from '#lib/server/media.js';
import {
	cancelSchedule,
	lastScheduleProblem,
	pendingSchedule,
	publishCapsFor,
	schedulePublish
} from '#lib/server/page-schedule.js';
import { PAGE_KIND, personTouched, refreshSeed } from '#lib/server/public-pages.js';
import { churchMoment, churchTimeToUtc } from '#lib/service-status.js';
import { seedOffer, seedOneAction } from '#lib/server/website-words-route.js';
import type { Actions, PageServerLoad, RequestEvent } from './$types';

export type { VideoChoice };
export type PhotoChoice = { ref: string; src: string; alt: string; library: boolean };

function slugOf(raw: string): PageSlug {
	if (!isPageSlug(raw)) error(404, 'There is no public page with that name.');
	return raw;
}

const mayPublish = (locals: App.Locals, slug: string) =>
	publishCapsFor(slug).every((c) => can(locals.roles, c));

/** The guard for publishing now or later: 403 unless every capability the page needs is held. */
function requirePublish(locals: App.Locals, slug: string, url: URL) {
	let who = requireCan(locals, 'pages.edit', url);
	for (const c of publishCapsFor(slug)) who = requireCan(locals, c, url);
	return who;
}

/** The pictures a page may use: ready library pictures, plus the hub's own approved photos. */
async function photoChoices(db: D1Database, meta: PageMeta): Promise<PhotoChoice[]> {
	const ready = (await listMedia(db, { filter: 'ready', kind: 'image' })).filter(isPublicReady);
	const out: PhotoChoice[] = ready.map((m) => {
		const img = mediaImage(m);
		return { ref: `media:${m.id}`, src: img.src, alt: m.alt, library: true };
	});
	const have = new Set(out.map((c) => c.ref));
	for (const { ref } of photoRefs(meta)) {
		const p = resolvePhoto(ref);
		if (p && !have.has(ref)) {
			out.push({ ref, src: photoSrc(p), alt: p.alt, library: false });
			have.add(ref);
		}
	}
	return out;
}

const revisionsOf = async (db: D1Database, doc: Doc | null) =>
	doc
		? (await listRevisions(db, doc.id)).slice(0, 30).map((r) => ({
				id: r.id,
				action: r.action,
				note: r.note,
				editedBy: r.editedBy,
				editedAt: r.editedAt
			}))
		: [];

export const load: PageServerLoad = async ({ params, locals, url }) => {
	requireCan(locals, 'pages.edit', url);
	const slug = slugOf(params.slug);
	const info = PAGE_INFO.find((p) => p.slug === slug)!;
	const doc = await getBySlug(env.DB, PAGE_KIND, slug);
	// An untouched Import copy opens as today's page, which is what visitors see.
	const worked = doc ? (await personTouched(env.DB, doc.id)).working : false;
	const checked = doc && worked ? validatePageMeta(doc.meta) : null;
	// A working copy that no longer passes the checks opens as today's code page, with a note.
	const meta = checked?.ok ? checked.meta : defaultPage(slug);
	// "Edit these words" on the live page, and they are a job's: those are kept in Job wording.
	const section = url.searchParams.get('section') ?? '';
	const words = url.searchParams.get('words') ?? '';
	const home =
		section && words ? wordsHome(await withJobWording(env.DB, meta), section, words) : null;
	if (home)
		redirect(
			303,
			`${withFrom(home, `${info.path}#${section}`)}&words=${encodeURIComponent(words)}`
		);
	const [revisions, schedule, lastProblem, photos, videos, seed] = await Promise.all([
		revisionsOf(env.DB, doc),
		doc ? pendingSchedule(env.DB, doc.id) : null,
		doc ? lastScheduleProblem(env.DB, doc.id) : null,
		photoChoices(env.DB, meta),
		videoChoices(env.DB),
		// 'Copy today's words in' for this page: only while it is missing or an untouched older copy.
		seedOffer(locals, slug, doc)
	]);
	return {
		slug,
		info,
		meta,
		brokenCopy: !!checked && !checked.ok,
		doc: doc
			? {
					status: doc.status,
					hasChanges: doc.hasChanges,
					updatedAt: doc.updatedAt,
					updatedBy: doc.updatedBy,
					published: doc.published ? { at: doc.published.at, by: doc.published.by } : null
				}
			: null,
		revisions,
		schedule: schedule
			? {
					publishAt: schedule.publishAt,
					when: churchMoment(schedule.publishAt),
					by: schedule.createdBy
				}
			: null,
		lastProblem: lastProblem
			? { when: churchMoment(lastProblem.publishAt), problem: lastProblem.problem ?? '' }
			: null,
		photos,
		videos,
		canPublish: mayPublish(locals, slug),
		seed,
		metaLimit: DOC_LIMITS.meta
	};
};

const text = (f: FormData, k: string) => String(f.get(k) ?? '');

function readMeta(raw: string): unknown {
	try {
		return JSON.parse(raw);
	} catch {
		return null;
	}
}

/** Every picture must be a ready library picture, one of the hub's own photos, or empty. */
async function photoProblems(db: D1Database, meta: PageMeta) {
	const ready = new Set(
		(await listMedia(db, { filter: 'ready', kind: 'image' }))
			.filter(isPublicReady)
			.map((m) => `media:${m.id}`)
	);
	const readyVideos = new Set(
		(await listMedia(db, { filter: 'ready', kind: 'video' }))
			.filter(isPublicReady)
			.map((m) => `media:${m.id}`)
	);
	const builtIn = new Set(knownPhotoIds().map((id) => `media:${id}`));
	return [
		...photoRefs(meta).filter(({ ref }) => !ready.has(ref) && !builtIn.has(ref)),
		// A video is a library item only, and must pass the same gate.
		...videoRefs(meta).filter(({ ref }) => !readyVideos.has(ref)),
		// A moments item is a ready library photo or a ready library video.
		...mediaRefs(meta).filter(
			({ ref }) => !ready.has(ref) && !readyVideos.has(ref) && !builtIn.has(ref)
		)
	].map(({ at }) => `${at}: should be media:<id> or empty`);
}

async function editable(slug: PageSlug, rota: string): Promise<Doc | string> {
	const doc = await getBySlug(env.DB, PAGE_KIND, slug);
	if (doc) return doc.status === 'archived' ? DOC_PROBLEM_WORDS.archived : doc;
	const info = PAGE_INFO.find((p) => p.slug === slug)!;
	const made = await createDocument(
		env.DB,
		{ kind: PAGE_KIND, slug, title: info.label, body: '', meta: defaultPage(slug) },
		rota
	);
	return made.ok ? made.doc : DOC_PROBLEM_WORDS[made.problem];
}

async function publishNow(event: RequestEvent, slug: PageSlug, note: string) {
	const { rota } = requirePublish(event.locals, slug, event.url);
	// Never publish older words from an untouched copy: bring it up to what visitors see.
	await refreshSeed(env.DB, slug);
	const doc = await getBySlug(env.DB, PAGE_KIND, slug);
	if (!doc) return fail(404, { message: 'Save the page first.' });
	if (!validatePageMeta(doc.meta).ok)
		return fail(400, { message: 'The saved copy does not pass the page checks. Save it again.' });
	const p = await publish(env.DB, doc.id, rota, note);
	if (!p.ok) return fail(400, { message: DOC_PROBLEM_WORDS[p.problem] });
	await audit(env.DB, rota, 'pages.publish', { slug });
	// "Publish now instead of <day>": a plan left waiting would later put its older words back.
	const dropped = await cancelSchedule(env.DB, doc.id);
	return {
		message: dropped
			? 'Published. Visitors see this now, and the planned publish is cancelled.'
			: 'Published. Visitors see this now.',
		updatedAt: p.doc.updatedAt
	};
}

export const actions: Actions = {
	/** Copies today's words into THIS page when it is missing or an untouched older copy (same audit as before). */
	seed: (event) => seedOneAction(event, slugOf(event.params.slug)),

	/** Save the working copy; then=publish makes it live straight after (if allowed). */
	save: async (event) => {
		const { params, request, locals, url } = event;
		const { rota } = requireCan(locals, 'pages.edit', url);
		const slug = slugOf(params.slug);
		const f = await request.formData();
		const note = text(f, 'note').replace(/\s+/g, ' ').trim().slice(0, DOC_LIMITS.note);
		const then = text(f, 'then');
		if (then === 'publish' && !mayPublish(locals, slug)) requirePublish(locals, slug, url);
		// The note is asked on Publish only (flow audit 8, Admin 10): a draft is private.
		if (!note && then === 'publish')
			return fail(400, { message: 'Say in a few words what you changed.', field: 'note' });

		const raw = readMeta(text(f, 'meta'));
		const checked = validatePageMeta(raw);
		const problems = checked.ok
			? await photoProblems(env.DB, checked.meta)
			: checked.problems.slice(0, 50);
		if (!checked.ok || problems.length)
			return fail(400, {
				message: 'Some things need fixing before this can be saved. They are marked in red.',
				problems: fieldProblems(problems)
			});
		const meta = checked.meta;
		if (JSON.stringify(meta).length > DOC_LIMITS.meta)
			return fail(400, { message: DOC_PROBLEM_WORDS['too-long'] });

		const before = await getBySlug(env.DB, PAGE_KIND, slug);
		const doc = await editable(slug, rota);
		if (typeof doc === 'string') return fail(400, { message: doc });
		const r = await saveDraft(
			env.DB,
			doc.id,
			{
				title: doc.title,
				body: '',
				meta,
				note,
				expectedUpdatedAt: before ? text(f, 'baseUpdatedAt') : doc.updatedAt
			},
			rota
		);
		if (!r.ok) {
			if (r.problem === 'conflict')
				return fail(409, {
					stale: true,
					message: `${doc.updatedBy || 'Someone'} saved this page while you were working. Your changes are still on screen but not saved. Note what you changed, reload, and make them again.`
				});
			return fail(400, { message: DOC_PROBLEM_WORDS[r.problem] });
		}
		if (then === 'publish') return publishNow(event, slug, note);
		return {
			message:
				then === 'preview'
					? 'Saved. The preview below shows it. Visitors still see the published page.'
					: 'Saved. Visitors still see the published page until you publish.',
			updatedAt: r.doc.updatedAt,
			preview: then === 'preview'
		};
	},

	/** Make the saved working copy live. */
	publish: async (event) => publishNow(event, slugOf(event.params.slug), ''),

	/** Plan the saved working copy to go live at a time on the church's clock. */
	schedule: async ({ params, request, locals, url }) => {
		const slug = slugOf(params.slug);
		const { rota, user } = requirePublish(locals, slug, url);
		const f = await request.formData();
		const at = churchTimeToUtc(text(f, 'date'), text(f, 'time'));
		if (!at) return fail(400, { message: 'Pick a day and a time.', field: 'when' });
		await refreshSeed(env.DB, slug);
		const doc = await getBySlug(env.DB, PAGE_KIND, slug);
		if (!doc) return fail(404, { message: 'Save the page first.', field: 'when' });
		const r = await schedulePublish(env.DB, doc, at, { rota, email: user.email });
		if (!r.ok)
			return fail(400, {
				field: 'when',
				message:
					r.problem === 'past'
						? 'That time has already gone. Pick a time later than now.'
						: r.problem === 'invalid'
							? 'The saved copy does not pass the page checks. Save it again first.'
							: DOC_PROBLEM_WORDS['not-found']
			});
		await audit(env.DB, rota, 'pages.schedule', { slug, at: r.schedule.publishAt });
		return { message: `Planned. It goes live on ${churchMoment(r.schedule.publishAt)}.` };
	},

	/** Cancel the pending plan. */
	cancelSchedule: async ({ params, locals, url }) => {
		const slug = slugOf(params.slug);
		const { rota } = requirePublish(locals, slug, url);
		const doc = await getBySlug(env.DB, PAGE_KIND, slug);
		if (!doc || !(await cancelSchedule(env.DB, doc.id)))
			return fail(400, { message: 'There was nothing planned.' });
		await audit(env.DB, rota, 'pages.schedule.cancel', { slug });
		return { message: 'Cancelled. Nothing will go live by itself.' };
	},

	/** Copy an old version into the working copy (live only once published). */
	restore: async ({ params, request, locals, url }) => {
		const { rota } = requireCan(locals, 'pages.edit', url);
		const slug = slugOf(params.slug);
		const doc = await getBySlug(env.DB, PAGE_KIND, slug);
		if (!doc) return fail(404, { message: 'That page has no history yet.' });
		const id = Number(text(await request.formData(), 'revision'));
		if (!Number.isInteger(id)) return fail(400, { message: 'Pick a version to bring back.' });
		const r = await restore(env.DB, doc.id, id, rota);
		if (!r.ok) return fail(400, { message: DOC_PROBLEM_WORDS[r.problem] });
		return {
			message: 'That version is back in the editor. Publish it when it looks right.',
			updatedAt: r.doc.updatedAt,
			restored: true
		};
	}
};
