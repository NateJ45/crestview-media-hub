// Invitations (/admin/content/invites): for each job and for Social, whether it is "Looking for
// people" (an invitation can then show on home even with no open Sundays) and the one short
// open-Sundays line; Social also carries its own words (the jobs use their Job wording). Each
// save is live at once, with a note on what changed. Layout guards do not cover form actions, so
// the load and the action check 'pages.edit'. Worship and Youth are not here and never will be.
import { env } from 'cloudflare:workers';
import { fail } from '@sveltejs/kit';
import {
	DEFAULT_OPEN_LINE,
	INVITE_FIELD_INFO,
	INVITE_KEYS,
	inviteMetaOf,
	inviteWords,
	isInviteKey,
	validateInvite
} from '#lib/invites.js';
import { DOC_LIMITS, DOC_PROBLEM_WORDS } from '#lib/server/documents.js';
import { requireCan } from '#lib/server/guards.js';
import { getInviteDoc, saveInvite } from '#lib/server/invites.js';
import { getJobWording } from '#lib/server/job-wording.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	requireCan(locals, 'pages.edit', url);
	const jobs = await getJobWording(env.DB);
	const rows = await Promise.all(
		INVITE_KEYS.map(async (key) => {
			const doc = await getInviteDoc(env.DB, key);
			// The working copy: what the form opens with.
			const meta = inviteMetaOf(doc?.meta);
			const words = inviteWords(key, jobs, meta);
			return {
				key,
				name: words.name,
				own: key === 'social',
				looking: meta.looking,
				live: doc?.status === 'published',
				updatedAt: doc?.updatedAt ?? '',
				updatedBy: doc?.updatedBy ?? '',
				// Social's own words, and the open line, as typed (blank = the built-in).
				fields: Object.fromEntries(
					INVITE_FIELD_INFO.map((i) => [i.key, meta.fields[i.key] ?? ''])
				) as Record<string, string>,
				// What shows when a field is blank.
				builtIn: words
			};
		})
	);
	return { rows, fieldInfo: INVITE_FIELD_INFO, defaultOpen: DEFAULT_OPEN_LINE };
};

const text = (f: FormData, k: string) => String(f.get(k) ?? '');

export const actions: Actions = {
	save: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'pages.edit', url);
		const f = await request.formData();
		const key = text(f, 'key');
		if (!isInviteKey(key)) return fail(400, { key, message: 'Pick one of the invitations.' });
		const own = key === 'social';
		const values = Object.fromEntries(
			INVITE_FIELD_INFO.filter((i) => own || i.key === 'open').map((i) => [i.key, text(f, i.key)])
		);
		const checked = validateInvite({ ...values, looking: f.has('looking') });
		const note = text(f, 'note').replace(/\s+/g, ' ').trim().slice(0, DOC_LIMITS.note);
		if (!checked.ok)
			return fail(400, {
				key,
				message: 'Some of this needs another look. The problems are beside the fields.',
				problems: checked.problems
			});
		if (!note)
			return fail(400, {
				key,
				message: 'Say in a few words what you changed.',
				problems: [{ field: 'note', message: 'Say in a few words what you changed.' }]
			});
		const r = await saveInvite(
			env.DB,
			key,
			checked.meta,
			note,
			rota,
			text(f, 'baseUpdatedAt') || undefined
		);
		if (!r.ok)
			return fail(r.problem === 'conflict' ? 409 : 400, {
				key,
				message:
					r.problem === 'conflict'
						? 'Someone changed this while you were editing. Reload to see theirs, then save again.'
						: DOC_PROBLEM_WORDS[r.problem]
			});
		return { key, message: 'Saved. It is live now.' };
	}
};
