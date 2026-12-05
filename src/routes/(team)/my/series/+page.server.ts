// The sermon series calendar for the team (docs/REFERENCE.md "Sunday prep"), read only: the series that are
// running or coming up, their Sundays, who preaches (first names) and the finished artwork.
// Art due dates and statuses are leaders' working notes, so they are not sent here.
import { env } from 'cloudflare:workers';
import { todayIso } from '#lib/server/db.js';
import { requireCan } from '#lib/server/guards.js';
import { listSeries } from '#lib/server/prep.js';
import { getMediaMany, mediaUrl } from '#lib/server/media.js';
import { seriesState } from '#lib/prep.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	requireCan(locals, 'prep.read', url);
	const today = todayIso();
	const all = (await listSeries(env.DB)).filter((s) => seriesState(s, today) !== 'past');
	const media = await getMediaMany(env.DB, all.map((s) => s.artMedia).filter(Boolean));
	return {
		today,
		series: all.map((s) => {
			const m = s.artMedia ? media.get(s.artMedia) : undefined;
			return {
				id: s.id,
				title: s.title,
				firstSunday: s.firstSunday,
				lastSunday: s.lastSunday,
				preachers: s.preachers,
				state: seriesState(s, today),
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
