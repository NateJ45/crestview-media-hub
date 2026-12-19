// Once a month, on the 1st to 3rd (church date), one line for the leaders about last month's songs
// (README "Hub integrations"). Counts only, from `songs` and `song_uses` (live rows): never titles,
// lyrics, CCLI numbers or money. Once per month through hub_state and a stable event key.
import { eventKey, type HubEvent } from '#lib/hub-events.js';
import { CHURCH_TZ } from '#lib/service-status.js';
import {
	churchDate,
	inSummaryWindow,
	previousMonth,
	summaryText,
	type SongMonthCounts
} from '#lib/song-summary.js';
import { getState, setState, type Producer } from './hub-events.js';

export async function songMonthCounts(db: D1Database, month: string): Promise<SongMonthCounts> {
	const from = `${month}-01`;
	const to = `${month}-32`;
	const row = await db
		.prepare(
			`SELECT COUNT(DISTINCT u.song_id) AS songs, COUNT(*) AS uses,
			        COUNT(DISTINCT u.service_date || '|' || u.service) AS services,
			        COALESCE(SUM(u.streamed), 0) AS streamed, COALESCE(SUM(u.recorded), 0) AS recorded
			 FROM song_uses u JOIN songs s ON s.id = u.song_id
			 WHERE u.archived_at IS NULL AND s.archived_at IS NULL
			   AND u.service_date >= ?1 AND u.service_date < ?2`
		)
		.bind(from, to)
		.first<Omit<SongMonthCounts, 'firstTime'>>();
	const first = await db
		.prepare(
			`SELECT COUNT(*) AS c FROM (
			   SELECT u.song_id FROM song_uses u JOIN songs s ON s.id = u.song_id
			   WHERE u.archived_at IS NULL AND s.archived_at IS NULL
			   GROUP BY u.song_id HAVING MIN(u.service_date) >= ?1 AND MIN(u.service_date) < ?2)`
		)
		.bind(from, to)
		.first<{ c: number }>();
	return {
		songs: row?.songs ?? 0,
		uses: row?.uses ?? 0,
		services: row?.services ?? 0,
		streamed: row?.streamed ?? 0,
		recorded: row?.recorded ?? 0,
		firstTime: first?.c ?? 0
	};
}

export const produceSongSummary: Producer = async ({ db, now }) => {
	try {
		const today = churchDate(now, CHURCH_TZ);
		if (!inSummaryWindow(today)) return [];
		const month = previousMonth(today);
		const stateKey = `song-summary:${month}`;
		if (await getState(db, stateKey)) return [];
		const text = summaryText(await songMonthCounts(db, month));
		await setState(db, stateKey, 'done', now);
		if (!text) return [];
		const event: HubEvent = {
			key: eventKey('song-summary', month),
			kind: 'song-summary',
			room: 'leaders',
			text,
			href: '/admin/report?show=songs',
			at: now.toISOString()
		};
		return [event];
	} catch {
		return [];
	}
};
