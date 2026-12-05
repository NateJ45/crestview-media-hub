// The month look-back (docs/REFERENCE.md "Social desk"): the poster types the month's average views per day
// and the best posts by hand from Meta's own insights. social.manage ONLY: every load and every
// action checks it (layout guards do not cover either), so a volunteer's board never carries a
// number. Views are the main number; there is no likes field and no ranking of people. The
// person is ALWAYS locals.rota. Archive, never delete. Audited.
import { env } from 'cloudflare:workers';
import { fail } from '@sveltejs/kit';
import { todayIso } from '#lib/server/db.js';
import { requireCan } from '#lib/server/guards.js';
import {
	addHighlight,
	archiveHighlight,
	getMonth,
	listHighlights,
	monthsViews,
	saveHighlight,
	setMonth,
	setRepost
} from '#lib/server/social-lookback.js';
import {
	LOOKBACK_HINTS,
	LOOKBACK_PROBLEM_WORDS,
	addMonths,
	isMonth,
	lastMonth,
	monthFrom,
	monthRun,
	monthWords,
	trendWords,
	viewsBars,
	viewsSentence,
	type LookbackProblem
} from '#lib/social-lookback.js';
import { dayWords, platformWords } from '#lib/social.js';
import type { Actions, PageServerLoad } from './$types';

const CHART_MONTHS = 6;

export const load: PageServerLoad = async ({ locals, url, depends }) => {
	depends('social:lookback');
	requireCan(locals, 'social.manage', url);
	const today = todayIso();
	const month = monthFrom(url.searchParams.get('month'), today);
	const run = monthRun(month, CHART_MONTHS);
	const [views, highlights, row] = await Promise.all([
		monthsViews(env.DB, run),
		listHighlights(env.DB, month),
		getMonth(env.DB, month)
	]);
	const cur = views[views.length - 1].viewsPerDay;
	const prev = views[views.length - 2]?.viewsPerDay ?? null;
	return {
		month,
		monthWords: monthWords(month),
		prev: addMonths(month, -1),
		next: addMonths(month, 1),
		isLast: month === lastMonth(today),
		viewsPerDay: cur,
		note: row.note,
		trend: trendWords(cur, prev),
		bars: viewsBars(views, month),
		sentence: viewsSentence(views),
		hints: LOOKBACK_HINTS,
		highlights: highlights.map((h) => ({
			id: h.id,
			title: h.title,
			where: platformWords(h.platform),
			platform: h.platform,
			postedOn: h.postedOn ?? '',
			day: h.postedOn ? dayWords(h.postedOn) : '',
			views: h.views,
			note: h.note,
			repost: h.repost
		}))
	};
};

const text = (f: FormData, k: string) => String(f.get(k) ?? '');
const words = (p: LookbackProblem | 'missing') =>
	p === 'missing' ? 'That one is not on the list any more.' : LOOKBACK_PROBLEM_WORDS[p];
const monthOf = (f: FormData) => {
	const m = text(f, 'month');
	return isMonth(m) ? m : '';
};

export const actions: Actions = {
	/** The month's views per day and a note. */
	month: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'social.manage', url);
		const f = await request.formData();
		const r = await setMonth(
			env.DB,
			monthOf(f),
			{ viewsPerDay: text(f, 'viewsPerDay'), note: text(f, 'note') },
			rota
		);
		if (!r.ok) return fail(400, { message: words(r.problem) });
		return { saved: 'month' };
	},

	/** A best post of the month, typed in by hand. */
	add: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'social.manage', url);
		const f = await request.formData();
		const r = await addHighlight(
			env.DB,
			monthOf(f),
			{
				title: text(f, 'title'),
				platform: text(f, 'platform'),
				postedOn: text(f, 'postedOn'),
				views: text(f, 'views'),
				note: text(f, 'note'),
				repost: text(f, 'repost')
			},
			rota
		);
		if (!r.ok) return fail(400, { sheetMessage: words(r.problem) });
		return { saved: 'post' };
	},

	/** Edit one of them. */
	save: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'social.manage', url);
		const f = await request.formData();
		const r = await saveHighlight(
			env.DB,
			text(f, 'id'),
			{
				title: text(f, 'title'),
				platform: text(f, 'platform'),
				postedOn: text(f, 'postedOn'),
				views: text(f, 'views'),
				note: text(f, 'note'),
				repost: text(f, 'repost')
			},
			rota
		);
		if (!r.ok) return fail(400, { sheetMessage: words(r.problem) });
		return { saved: 'post' };
	},

	/** "Worth reposting" on or off. */
	repost: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'social.manage', url);
		const f = await request.formData();
		const ok = await setRepost(env.DB, text(f, 'id'), text(f, 'repost') === 'on', rota);
		if (!ok) return fail(400, { message: words('missing') });
		return { saved: 'repost' };
	},

	/** Take one off the list. The row stays (archive, never delete). */
	archive: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'social.manage', url);
		const ok = await archiveHighlight(env.DB, text(await request.formData(), 'id'), rota);
		if (!ok) return fail(400, { message: words('missing') });
		return { saved: 'archive' };
	}
};
