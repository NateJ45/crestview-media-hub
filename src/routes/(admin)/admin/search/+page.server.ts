// Search upkeep (docs/SEARCH.md): searches that found nothing and what to do about each, the
// words that mean the same, and text read from pictures waiting for a person to check. Every
// action checks search.manage itself.
import { env } from 'cloudflare:workers';
import { fail, redirect } from '@sveltejs/kit';
import { requireCan } from '#lib/server/guards.js';
import { todayIso } from '#lib/server/db.js';
import { handleMiss, missList } from '#lib/server/search/loop.js';
import { guideGaps } from '#lib/server/search/ask-feedback.js';
import { archiveWordGroup, listWordGroups, saveWordGroup } from '#lib/server/search/words.js';
import { settleRead, unconfirmedReads } from '#lib/server/search/ai/ocr.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	requireCan(locals, 'search.manage', url);
	const [misses, gaps, words, reads, guides] = await Promise.all([
		missList(env.DB, todayIso()),
		guideGaps(env.DB, todayIso()),
		listWordGroups(env.DB),
		unconfirmedReads(env.DB),
		env.DB.prepare(
			`SELECT slug, title FROM wiki_pages WHERE archived_at IS NULL AND unpublished = 0 AND area <> 'course' ORDER BY title`
		).all<{ slug: string; title: string }>()
	]);
	return { misses, gaps, words, reads, guides: guides.results };
};

const field = (f: FormData, k: string) => String(f.get(k) ?? '').trim();

export const actions: Actions = {
	saveWords: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'search.manage', url);
		const f = await request.formData();
		const r = await saveWordGroup(
			env.DB,
			{
				id: field(f, 'id') || undefined,
				words: field(f, 'words'),
				room: field(f, 'room'),
				job: field(f, 'job')
			},
			rota
		);
		if (!r.ok) return fail(400, { message: r.message });
		const miss = field(f, 'miss');
		if (miss) await handleMiss(env.DB, { norm: miss, how: 'word', by: rota });
		return { message: r.message };
	},
	archiveWords: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'search.manage', url);
		const r = await archiveWordGroup(env.DB, field(await request.formData(), 'id'), rota);
		return { message: r.message };
	},
	pin: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'search.manage', url);
		const f = await request.formData();
		const slug = field(f, 'guide');
		const guide = await env.DB.prepare(
			`SELECT title FROM wiki_pages WHERE slug = ?1 AND archived_at IS NULL AND unpublished = 0`
		)
			.bind(slug)
			.first<{ title: string }>();
		if (!guide) return fail(400, { message: 'Pick a guide first.' });
		await handleMiss(env.DB, {
			norm: field(f, 'miss'),
			how: 'pin',
			ref: `guide:${slug}`,
			by: rota
		});
		return { message: `That search now shows "${guide.title}" first.` };
	},
	startGuide: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'search.manage', url);
		requireCan(locals, 'guides.edit', url);
		const f = await request.formData();
		const words = field(f, 'words').slice(0, 80);
		await handleMiss(env.DB, { norm: field(f, 'miss'), how: 'guide', by: rota });
		redirect(303, `/admin/wiki/new?title=${encodeURIComponent(words)}`);
	},
	ignore: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'search.manage', url);
		await handleMiss(env.DB, {
			norm: field(await request.formData(), 'miss'),
			how: 'ignore',
			by: rota
		});
		return { message: 'Taken off the list.' };
	},
	read: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'search.manage', url);
		const f = await request.formData();
		const keep = field(f, 'keep') === '1';
		await settleRead(env.DB, { id: field(f, 'id'), text: field(f, 'text'), keep }, rota);
		return {
			message: keep ? 'Confirmed. It no longer says it may be wrong.' : 'Left out of search.'
		};
	}
};
