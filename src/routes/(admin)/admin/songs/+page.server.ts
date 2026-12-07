// The song use log and its report (songs.manage). Nothing here goes to the Sheet, nothing is
// emailed, no CCLI or SongSelect service is called and no lyrics are held. Archive, never delete.
import { env } from 'cloudflare:workers';
import { fail } from '@sveltejs/kit';
import { isDay, rangeOf, songReport, titleKey } from '#lib/licensing.js';
import { todayIso } from '#lib/server/db.js';
import { requireCan } from '#lib/server/guards.js';
import {
	archiveUse,
	restoreUse,
	listSongs,
	logUse,
	setSongArchived,
	songSuggestions,
	updateSong,
	usesBetween
} from '#lib/server/licensing.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	requireCan(locals, 'songs.manage', url);
	const today = todayIso();
	const { from, to } = rangeOf(url, today);
	const [songs, uses, suggestions] = await Promise.all([
		listSongs(env.DB),
		usesBetween(env.DB, from, to),
		songSuggestions(env.DB, from, to)
	]);
	const report = songReport(songs, uses, from, to);
	const byId = new Map(songs.map((s) => [s.id, s]));
	return {
		today,
		from,
		to,
		songs: songs.filter((s) => !s.archivedAt),
		archived: songs.filter((s) => s.archivedAt),
		report,
		uses: [...uses].reverse().map((u) => ({ ...u, title: byId.get(u.songId)?.title ?? '' })),
		suggestions
	};
};

const GONE = 'That is not there any more. Reload the page.';

export const actions: Actions = {
	// A song typed by a leader, or a pick from the song list, with how it was shared.
	log: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'songs.manage', url);
		const f = await request.formData();
		const field = (k: string) => String(f.get(k) ?? '');
		const r = await logUse(env.DB, rota, {
			title: field('title'),
			writers: field('writers'),
			ccli: field('ccli'),
			covered: field('covered') || 'unchecked',
			date: field('date'),
			service: field('service'),
			streamed: f.get('streamed') === 'on',
			recorded: f.get('recorded') === 'on'
		});
		if (r.ok) return { message: 'Logged.' };
		if ('problems' in r) return fail(400, { problems: r.problems });
		return fail(400, { problems: {}, message: r.message });
	},
	// One press on a song the order of worship printed. Only a title, day and service that are
	// really in the current suggestions are accepted: the page never posts a made-up song.
	suggest: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'songs.manage', url);
		const f = await request.formData();
		const field = (k: string) => String(f.get(k) ?? '');
		const date = field('date');
		const service = field('service');
		const key = titleKey(field('title'));
		if (!isDay(date)) return fail(400, { message: GONE });
		const real = (await songSuggestions(env.DB, date, date)).find(
			(s) => s.service === service && titleKey(s.title) === key
		);
		if (!real) return fail(404, { message: GONE });
		const r = await logUse(env.DB, rota, {
			title: real.title,
			writers: '',
			ccli: '',
			covered: 'unchecked',
			date,
			service,
			streamed: f.get('streamed') === 'on',
			recorded: f.get('recorded') === 'on',
			source: real.source
		});
		return r.ok ? { message: 'Added to the log.' } : fail(400, { message: GONE });
	},
	saveSong: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'songs.manage', url);
		const f = await request.formData();
		const field = (k: string) => String(f.get(k) ?? '');
		const r = await updateSong(env.DB, rota, field('id'), {
			title: field('title'),
			writers: field('writers'),
			ccli: field('ccli'),
			covered: field('covered')
		});
		if (r.ok) return { message: 'Saved.' };
		if ('missing' in r) return fail(404, { message: GONE });
		return fail(400, { problems: r.problems });
	},
	archiveSong: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'songs.manage', url);
		const id = String((await request.formData()).get('id') ?? '');
		return (await setSongArchived(env.DB, rota, id, true))
			? { message: 'Archived. What was sung with it still counts in the report.' }
			: fail(404, { message: GONE });
	},
	unarchiveSong: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'songs.manage', url);
		const id = String((await request.formData()).get('id') ?? '');
		return (await setSongArchived(env.DB, rota, id, false))
			? { message: 'Back on the song list.' }
			: fail(409, { message: 'Another song already has that title, so it could not come back.' });
	},
	removeUse: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'songs.manage', url);
		const id = String((await request.formData()).get('id') ?? '');
		return (await archiveUse(env.DB, rota, id))
			? { message: 'Taken off the log.' }
			: fail(404, { message: GONE });
	},
	restoreUse: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'songs.manage', url);
		const id = String((await request.formData()).get('id') ?? '');
		return (await restoreUse(env.DB, rota, id))
			? { message: 'Back on the log.' }
			: fail(404, { message: GONE });
	}
};
