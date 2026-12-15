// One meeting's editor (/admin/meetings/<slug>). Layout guards do not cover form actions, so
// every action checks 'meetings.edit' again. Saving changes only the working copy; people see
// it once it is published. Archive, never delete.
import { env } from 'cloudflare:workers';
import { error, fail } from '@sveltejs/kit';
import { audienceChoices } from '#lib/announcements.js';
import {
	checkMeeting,
	MEETING_KIND,
	meetingMeta,
	readMeetingMeta,
	type MeetingInput
} from '#lib/meetings.js';
import {
	archive,
	DOC_LIMITS,
	DOC_PROBLEM_WORDS,
	getBySlug,
	listRevisions,
	publish,
	restore,
	saveDraft,
	unarchive
} from '#lib/server/documents.js';
import { requireCan } from '#lib/server/guards.js';
import { queuePush } from '#lib/server/push-run.js';
import { rsvpCounts } from '#lib/server/meetings.js';
import { can } from '#lib/capabilities.js';
import { minorsNow } from '#lib/server/minors.js';
import type { Actions, PageServerLoad } from './$types';

async function itemFor(locals: App.Locals, url: URL, slug: string) {
	const who = requireCan(locals, 'meetings.edit', url);
	const doc = await getBySlug(env.DB, MEETING_KIND, slug);
	if (!doc) error(404, 'There is no meeting at that address.');
	return { ...who, doc };
}

export const load: PageServerLoad = async ({ params, locals, url }) => {
	const { doc } = await itemFor(locals, url, params.slug);
	const [counts, minors, revisions] = await Promise.all([
		rsvpCounts(env.DB),
		can(locals.roles, 'minors.read') ? minorsNow(env.DB) : null,
		listRevisions(env.DB, doc.id)
	]);
	const answers = counts.get(doc.slug) ?? { yes: [], no: [] };
	return {
		slug: doc.slug,
		audiences: audienceChoices(),
		answers,
		under18: minors ? [...minors.keys()] : [],
		doc: {
			status: doc.status,
			title: doc.title,
			body: doc.body,
			...readMeetingMeta(doc.meta),
			hasChanges: doc.hasChanges,
			updatedAt: doc.updatedAt,
			updatedBy: doc.updatedBy,
			published: doc.published ? { at: doc.published.at, by: doc.published.by } : null
		},
		revisions: revisions.slice(0, 30).map((r) => ({
			id: r.id,
			action: r.action,
			note: r.note,
			editedBy: r.editedBy,
			editedAt: r.editedAt
		}))
	};
};

const text = (f: FormData, k: string) => String(f.get(k) ?? '');

export const actions: Actions = {
	/** Save the working copy; with publish=1, make it live straight after. */
	save: async ({ params, request, locals, url }) => {
		const { rota, doc } = await itemFor(locals, url, params.slug);
		const f = await request.formData();
		const values: MeetingInput & { note: string } = {
			title: text(f, 'title').replace(/\s+/g, ' ').trim(),
			body: text(f, 'body').replace(/\r\n?/g, '\n'),
			date: text(f, 'date').trim(),
			start: text(f, 'start').trim(),
			end: text(f, 'end').trim(),
			place: text(f, 'place').replace(/\s+/g, ' ').trim(),
			audience: text(f, 'audience'),
			note: text(f, 'note').replace(/\s+/g, ' ').trim().slice(0, DOC_LIMITS.note)
		};
		const bad = checkMeeting(values);
		if (bad) return fail(400, { ...bad, values });
		const goLive = text(f, 'publish') === '1';
		const r = await saveDraft(
			env.DB,
			doc.id,
			{
				title: values.title,
				body: values.body,
				meta: meetingMeta(values),
				note: values.note,
				expectedUpdatedAt: text(f, 'baseUpdatedAt') || undefined
			},
			rota
		);
		if (!r.ok) {
			if (r.problem === 'conflict')
				return fail(409, {
					field: '',
					message: `${doc.updatedBy || 'Someone'} changed this while you were writing. Your text is kept below. Copy what you need, then reload.`,
					values
				});
			return fail(400, { field: '', message: DOC_PROBLEM_WORDS[r.problem], values });
		}
		if (goLive) {
			const p = await publish(env.DB, r.doc.id, rota, values.note);
			if (!p.ok) return fail(400, { field: '', message: DOC_PROBLEM_WORDS[p.problem], values });
			queuePush(); // anyone it is meant for now has an answer to give
			return { message: 'Published. People see it in For you now.', updatedAt: p.doc.updatedAt };
		}
		return {
			message: 'Saved as a draft. Nobody sees it until you publish.',
			updatedAt: r.doc.updatedAt
		};
	},

	restore: async ({ params, request, locals, url }) => {
		const { rota, doc } = await itemFor(locals, url, params.slug);
		const id = Number(text(await request.formData(), 'revision'));
		if (!Number.isInteger(id)) return fail(400, { message: 'Pick a version to bring back.' });
		const r = await restore(env.DB, doc.id, id, rota);
		if (!r.ok) return fail(400, { message: DOC_PROBLEM_WORDS[r.problem] });
		return {
			message: 'That version is back as a draft. Publish it when it looks right.',
			updatedAt: r.doc.updatedAt,
			restored: true
		};
	},

	/** Takes it out of For you and calendar feeds. Kept, and can be brought back. */
	archive: async ({ params, locals, url }) => {
		const { rota, doc } = await itemFor(locals, url, params.slug);
		const r = await archive(env.DB, doc.id, rota);
		if (!r.ok) return fail(400, { message: DOC_PROBLEM_WORDS[r.problem] });
		return {
			message: 'Archived. Nobody is asked about it now.',
			updatedAt: r.doc.updatedAt,
			restored: true
		};
	},

	unarchive: async ({ params, locals, url }) => {
		const { rota, doc } = await itemFor(locals, url, params.slug);
		const r = await unarchive(env.DB, doc.id, rota);
		if (!r.ok) return fail(400, { message: DOC_PROBLEM_WORDS[r.problem] });
		return { message: 'Brought back.', updatedAt: r.doc.updatedAt, restored: true };
	}
};
