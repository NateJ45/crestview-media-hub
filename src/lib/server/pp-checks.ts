// ProPresenter playlist checks (README "Hub integrations"): from what the booth bridge last said
// (booth_playlist: the playlist's name and presentation titles, never slide words), say when a
// playlist is loaded and how it differs from this Sunday's order of worship. Reads D1 only: the
// bridge stays read only here and nothing is fetched. Needs the ProPresenter link on AND this
// service switched on. Never throws.
import { cleanEventText, eventKey, type HubEvent } from '#lib/hub-events.js';
import { checkPlaylist, diffText, loadedText } from '#lib/pp-playlist.js';
import { loadedPlaylist } from './booth.js';
import { todayIso } from './db.js';
import type { Producer } from './hub-events.js';
import { loadOrder } from './team-order.js';

const SERVICES = ['Traditional', 'Contemporary'] as const;

export const producePpChecks: Producer = async ({ db, now }) => {
	try {
		const pl = await loadedPlaylist(db);
		if (!pl || now.getTime() - Date.parse(pl.at) > 12 * 60 * 60 * 1000) return [];
		const day = todayIso(now);
		const sig = eventKey(day, pl.name, pl.items.length, pl.at.slice(0, 16));
		const out: HubEvent[] = [
			{
				key: eventKey('pp-playlist-loaded', sig),
				kind: 'pp-playlist-loaded',
				room: 'crew',
				text: cleanEventText(loadedText(pl.name, pl.items.length)),
				at: pl.at
			}
		];
		// Only the week's own order (read from the planner's document or a plan) is compared: the
		// usual order is not this Sunday's list.
		const o = await loadOrder(db, '', day);
		const week = SERVICES.flatMap((s) => o.week[s]?.order.sections ?? []);
		// A day with only special services: their own orders.
		const own = Object.values(o.specials).flatMap((s) => s.read?.order.sections ?? []);
		const songs = (week.length ? week : own)
			.flatMap((sec) => sec.items)
			.filter((i) => i.kind === 'song');
		if (songs.length) {
			const text = diffText(checkPlaylist(pl.items, songs));
			if (text)
				out.push({
					key: eventKey('pp-playlist-diff', sig, text.length, songs.length),
					kind: 'pp-playlist-diff',
					room: 'crew',
					text: cleanEventText(text),
					href: '/my/schedule/next?tab=order',
					at: pl.at
				});
		}
		return out;
	} catch {
		return [];
	}
};
