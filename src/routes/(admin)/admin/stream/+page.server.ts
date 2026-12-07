// The stream report for leaders: how the livestream did each Sunday, as counts (docs/REFERENCE.md
// "Stream report"). Read needs `stream.read`, typing or archiving a row `stream.edit`; both are
// re-checked in every load and action. Nothing public, nothing emailed, nothing to the Sheet.
import { env } from 'cloudflare:workers';
import { fail } from '@sveltejs/kit';
import { can } from '#lib/capabilities.js';
import { addDays, todayIso } from '#lib/server/db.js';
import { requireCan } from '#lib/server/guards.js';
import {
	archiveStreamRow,
	listStream,
	restoreStreamRow,
	saveStreamRow,
	streamHealthOn
} from '#lib/server/stream-report.js';
import { STREAM_SOURCES } from '#lib/server/stream-sources.js';
import { PLATFORM_WORDS, weeklyTrend } from '#lib/stream.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url, depends }) => {
	requireCan(locals, 'stream.read', url);
	depends('rota:data');
	const today = todayIso();
	const rows = await listStream(env.DB, addDays(today, -7 * 26));
	const days = [...new Set(rows.map((r) => r.date))].sort().reverse();
	const asked = url.searchParams.get('date') ?? '';
	const date = days.includes(asked) ? asked : (days[0] ?? '');
	return {
		today,
		rows,
		date,
		trend: weeklyTrend(rows, 12),
		health: date ? await streamHealthOn(env.DB, date) : [],
		canEdit: can(locals.roles, 'stream.edit'),
		// Which sources are switched on, by name only. Never a key.
		sources: STREAM_SOURCES.map((s) => ({
			platform: PLATFORM_WORDS[s.id],
			on: s.enabled(env)
		}))
	};
};

const read = async (request: Request) => {
	const f = await request.formData();
	return (k: string) => String(f.get(k) ?? '');
};

export const actions: Actions = {
	save: async ({ locals, url, request }) => {
		const { rota } = requireCan(locals, 'stream.edit', url);
		const field = await read(request);
		const r = await saveStreamRow(
			env.DB,
			{
				date: field('date'),
				service: field('service'),
				platform: field('platform'),
				peak: field('peak'),
				views24h: field('views24h'),
				views7d: field('views7d'),
				watch: field('watch')
			},
			rota
		);
		return r.ok
			? { ok: true, message: 'Saved. Only leaders see it.' }
			: fail(400, { message: r.message });
	},
	archive: async ({ locals, url }) => {
		const { rota } = requireCan(locals, 'stream.edit', url);
		const done = await archiveStreamRow(
			env.DB,
			{
				date: url.searchParams.get('date') ?? '',
				service: url.searchParams.get('service') ?? '',
				platform: url.searchParams.get('platform') ?? ''
			},
			rota
		);
		return done
			? { ok: true, message: 'Taken off the report.' }
			: fail(404, { message: 'That row is already gone.' });
	},
	restore: async ({ locals, url }) => {
		const { rota } = requireCan(locals, 'stream.edit', url);
		const done = await restoreStreamRow(
			env.DB,
			{
				date: url.searchParams.get('date') ?? '',
				service: url.searchParams.get('service') ?? '',
				platform: url.searchParams.get('platform') ?? ''
			},
			rota
		);
		return done
			? { ok: true, message: 'Back on the report.' }
			: fail(404, { message: 'That row is already back.' });
	}
};
