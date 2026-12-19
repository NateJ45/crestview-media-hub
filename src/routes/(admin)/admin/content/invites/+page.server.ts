// The invitations: no page shows these words since Home was redesigned, so the editor went (Nathan,
// 2026-12-19, docs/LEADER-PAGES-PLAN.md step 11). What was written is still stored (`documents`, kind `invite`).
// The address forwards to Website and words; the actions stay for a tab left open on the old build.
import { env } from 'cloudflare:workers';
import { fail, redirect } from '@sveltejs/kit';
import { INVITE_FIELD_INFO, isInviteKey, validateInvite } from '#lib/invites.js';
import { DOC_LIMITS, DOC_PROBLEM_WORDS } from '#lib/server/documents.js';
import { requireCan } from '#lib/server/guards.js';
import { saveInvite } from '#lib/server/invites.js';

import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals, url }) => {
	requireCan(locals, 'pages.edit', url);
	redirect(308, '/admin/content');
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
