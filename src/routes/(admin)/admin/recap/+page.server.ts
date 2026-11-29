// The Sunday recap for coordinators: make it, edit the words, type the viewer number, and
// publish it as team news or keep it private. Every load and action re-checks.
import { env } from 'cloudflare:workers';
import { fail } from '@sveltejs/kit';
import { recapWords } from '#lib/recap.js';
import { todayIso } from '#lib/server/db.js';
import { requireCan } from '#lib/server/guards.js';
import { generateRecap, getRecap, publishRecap, recapDays, saveRecap } from '#lib/server/recap.js';
import { thanksOn } from '#lib/server/thanks.js';
import { longDate } from '#lib/team.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url, depends }) => {
	requireCan(locals, 'recap.manage', url);
	depends('rota:data');
	const days = await recapDays(env.DB, todayIso());
	const asked = url.searchParams.get('date') ?? '';
	const date = /^\d{4}-\d{2}-\d{2}$/.test(asked) ? asked : (days[0] ?? '');
	const recap = date ? await getRecap(env.DB, date) : null;
	return {
		days: date && !days.includes(date) ? [date, ...days] : days,
		date,
		recap,
		draft: recap ? recapWords(recap.data, recap.viewers) : '',
		thanks: date ? await thanksOn(env.DB, date) : []
	};
};

const read = async (request: Request) => {
	const f = await request.formData();
	return (k: string) => String(f.get(k) ?? '');
};

export const actions: Actions = {
	make: async ({ locals, url, request }) => {
		const { rota } = requireCan(locals, 'recap.manage', url);
		const field = await read(request);
		const made = await generateRecap(env.DB, field('date'), rota);
		return made
			? { ok: true, message: 'The facts are up to date.' }
			: fail(400, { message: 'Nobody was on the rota that day, or it has not happened yet.' });
	},
	save: async ({ locals, url, request }) => {
		const { rota } = requireCan(locals, 'recap.manage', url);
		const field = await read(request);
		const r = await saveRecap(
			env.DB,
			field('date'),
			{ words: field('words'), viewers: field('viewers') },
			rota
		);
		return r.ok
			? { ok: true, message: 'Saved. Only coordinators see it.' }
			: fail(400, { message: r.message });
	},
	publish: async ({ locals, url, request }) => {
		const { rota } = requireCan(locals, 'recap.manage', url);
		requireCan(locals, 'news.edit', url);
		const field = await read(request);
		const date = field('date');
		const saved = await saveRecap(
			env.DB,
			date,
			{ words: field('words'), viewers: field('viewers') },
			rota
		);
		if (!saved.ok) return fail(400, { message: saved.message });
		const r = await publishRecap(
			env.DB,
			date,
			field('audience'),
			`Sunday recap: ${longDate(date)}`,
			rota
		);
		return r.ok
			? { ok: true, message: 'Published to Team news.' }
			: fail(400, { message: r.message });
	}
};
