// The youth account's end-of-term review (README "Social desk", youth account). For youth
// approvers, coordinators and admins (social.youth.oversee) while the hub setting "Youth
// account" is on (404 otherwise); every load and action checks both. Counts from the youth
// cards beside the written part, stored as a `documents` row (kind youth-term). No list of who
// made what, no ranking of students, nothing red. The person is locals.rota.
import { env } from 'cloudflare:workers';
import { fail } from '@sveltejs/kit';
import { todayIso } from '#lib/server/db.js';
import { requireCan } from '#lib/server/guards.js';
import { requireYouthOn } from '#lib/server/hub-settings.js';
import { getTermReview, saveTermReview, termFacts } from '#lib/server/youth-term.js';
import {
	TERM_FIELD_WORDS,
	TERM_TEXT_MAX,
	cleanTermWords,
	isTermSlug,
	shiftTerm,
	term,
	termFrom,
	termOf
} from '#lib/youth-term.js';
import type { Actions, PageServerLoad } from './$types';

const first = (by: string) => by.split(/\s+/)[0] ?? '';

export const load: PageServerLoad = async ({ locals, url, setHeaders, depends }) => {
	setHeaders({ 'cache-control': 'private, no-store' });
	depends('social:term');
	await requireYouthOn(env.DB);
	requireCan(locals, 'social.youth.oversee', url);
	const today = todayIso();
	const t = termFrom(url.searchParams.get('term'), today);
	const now = termOf(today);
	const [facts, review] = await Promise.all([termFacts(env.DB, t), getTermReview(env.DB, t)]);
	return {
		term: t,
		current: t.slug === now.slug,
		prev: shiftTerm(t, -1),
		// No looking past the term we are in.
		next: t.slug === now.slug ? null : shiftTerm(t, 1),
		facts,
		words: review.words,
		saved: review.saved ? { by: first(review.saved.by), at: review.saved.at } : null,
		textMax: TERM_TEXT_MAX
	};
};

export const actions: Actions = {
	save: async ({ request, locals, url }) => {
		await requireYouthOn(env.DB);
		const { rota } = requireCan(locals, 'social.youth.oversee', url);
		const f = await request.formData();
		const slug = String(f.get('term') ?? '');
		if (!isTermSlug(slug) || term(slug).from > todayIso())
			return fail(400, { message: 'That term is not one you can write about yet.' });
		const clean = cleanTermWords(Object.fromEntries(f));
		if (!clean.ok) return fail(400, { message: TERM_FIELD_WORDS[clean.field], field: clean.field });
		const r = await saveTermReview(env.DB, term(slug), clean.value, rota);
		return r.ok ? { saved: true } : fail(400, { message: 'That did not save. Try again.' });
	}
};
