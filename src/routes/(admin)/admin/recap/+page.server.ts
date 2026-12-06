// The Sunday recap for coordinators: make it, edit the words, type the viewer number, and
// publish it as team news or keep it private. Every load and action re-checks.
import { env } from 'cloudflare:workers';
import { fail } from '@sveltejs/kit';
import { can } from '#lib/capabilities.js';
import { recapWords } from '#lib/recap.js';
import { baseline, headlines, shiftDay } from '#lib/report.js';
import { weekStrip } from '#lib/recap-week.js';
import { todayIso } from '#lib/server/db.js';
import { requireCan } from '#lib/server/guards.js';
import { generateRecap, getRecap, publishRecap, recapDays, saveRecap } from '#lib/server/recap.js';
import { healthData } from '#lib/server/rota-health.js';
import { computeStats, listDailyStats } from '#lib/server/stats.js';
import { streamOn } from '#lib/server/stream-report.js';
import { streamSentence } from '#lib/stream.js';
import { thanksOn } from '#lib/server/thanks.js';
import { longDate } from '#lib/team.js';
import type { Actions, PageServerLoad } from './$types';

/** The "This week" strip: only for leaders who can read both the report and Rota health. */
async function strip(locals: App.Locals, today: string) {
	if (!can(locals.roles, 'report.read') || !can(locals.roles, 'health.read')) return null;
	try {
		const [current, stored, health] = await Promise.all([
			computeStats(env.DB, today),
			listDailyStats(env.DB, shiftDay(today, -90)),
			healthData(env.DB, today)
		]);
		const rows = [...stored.filter((r) => r.day !== today), current];
		return weekStrip(headlines(current, baseline(rows, today, 90)), health);
	} catch {
		return null;
	}
}

export const load: PageServerLoad = async ({ locals, url, depends }) => {
	requireCan(locals, 'recap.manage', url);
	depends('rota:data');
	const today = todayIso();
	// Everything starts at once (docs/PERFORMANCE.md "Leaders area, 2026-12-05"): the day's own
	// reads wait only for the list of days, and not even for that when the address names a day,
	// while the strip (the slowest part) runs beside them instead of in front.
	const asked = url.searchParams.get('date') ?? '';
	const daysP = recapDays(env.DB, today);
	const dateP = /^\d{4}-\d{2}-\d{2}$/.test(asked)
		? Promise.resolve(asked)
		: daysP.then((d) => d[0] ?? '');
	const [days, week, date, recap, stream, thanks] = await Promise.all([
		daysP,
		strip(locals, today),
		dateP,
		dateP.then((d) => (d ? getRecap(env.DB, d) : null)),
		// The stream line is for leaders who may read the stream report; counts and words only.
		dateP.then((d) => (d && can(locals.roles, 'stream.read') ? streamOn(env.DB, d) : [])),
		dateP.then((d) => (d ? thanksOn(env.DB, d) : []))
	]);
	const streamNumbers = streamSentence(stream);
	return {
		week,
		days: date && !days.includes(date) ? [date, ...days] : days,
		date,
		recap,
		draft: recap ? recapWords(recap.data, recap.viewers, streamNumbers) : '',
		streamNumbers,
		streamLink: can(locals.roles, 'stream.read'),
		thanks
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
			? { ok: true, message: 'Saved. Only leaders see it.' }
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
