// The sermon series calendar for the team (docs/REFERENCE.md "Sunday prep"), read only: the series that are
// running or coming up, their Sundays, who preaches (first names) and the finished artwork.
// Art due dates and statuses are leaders' working notes, sent only to Creative people (who make
// the art: flow audit package 7) as one calm line. A leader with 'prep.manage' also gets the
// editor's data (every series, archived too, and the artwork choices) in `manage`, and the actions
// to save, archive and bring back (series-route.ts); for anyone else `manage` is not in the data.
import { env } from 'cloudflare:workers';
import { todayIso } from '#lib/server/db.js';
import { requireCan } from '#lib/server/guards.js';
import { listSeries } from '#lib/server/prep.js';
import { getMediaMany, mediaUrl } from '#lib/server/media.js';
import { artWords, seriesState } from '#lib/prep.js';
import { can } from '#lib/capabilities.js';
import { loadSeriesManage, seriesActions } from '#lib/server/series-route.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	requireCan(locals, 'prep.read', url);
	const manage = loadSeriesManage(locals, url);
	const today = todayIso();
	const creative = can(locals.roles, 'shoots.read');
	const all = (await listSeries(env.DB)).filter((s) => seriesState(s, today) !== 'past');
	const media = await getMediaMany(env.DB, all.map((s) => s.artMedia).filter(Boolean));
	const managed = await manage;
	return {
		...(managed ? { manage: managed } : {}),
		today,
		loop: can(locals.roles, 'loop.view'),
		series: all.map((s) => {
			const m = s.artMedia ? media.get(s.artMedia) : undefined;
			return {
				id: s.id,
				title: s.title,
				firstSunday: s.firstSunday,
				lastSunday: s.lastSunday,
				preachers: s.preachers,
				state: seriesState(s, today),
				artLine: creative ? artWords(s, today) : '',
				art:
					m && s.artStatus === 'done'
						? {
								src: mediaUrl(m.id, m.sizes[m.sizes.length - 1] ?? 0),
								alt: m.alt,
								width: m.width,
								height: m.height
							}
						: null
			};
		})
	};
};

export const actions: Actions = seriesActions;
