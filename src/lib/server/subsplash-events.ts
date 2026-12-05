// Subsplash as hub events (README "Hub integrations"). No Subsplash request at all: this only
// compares what the feed already stored in `subsplash_items` (titles, days, start times) with
// what it saw last time (`hub_state`). A new sermon tells Leaders once; a live time that has just
// started tells the Sunday crew. The first run only records the sermons it finds, so old ones are
// never announced.
import { cleanEventText, eventKey, type HubEvent } from '#lib/hub-events.js';
import { getState, setState, type Producer } from './hub-events.js';

const SEEN_KEY = 'subsplash-seen';
/** A live time counts as "now" for this long after it starts. */
export const LIVE_WINDOW_MS = 5 * 60 * 1000;
const SEEN_MAX_CHARS = 1800;

interface Item {
	kind: 'sermon' | 'live';
	id: string;
	title: string;
	starts_at: string | null;
}

export const produceSubsplashEvents: Producer = async (ctx) => {
	try {
		const { results } = await ctx.db
			.prepare(`SELECT kind, id, title, starts_at FROM subsplash_items ORDER BY kind, position`)
			.all<Item>();
		if (!results.length) return [];
		const at = ctx.now.toISOString();
		const out: HubEvent[] = [];

		const sermons = results.filter((r) => r.kind === 'sermon');
		const stored = await getState(ctx.db, SEEN_KEY);
		if (stored === null) {
			if (sermons.length)
				await setState(ctx.db, SEEN_KEY, packIds(sermons.map((s) => s.id)), ctx.now);
		} else {
			const seen = new Set(stored.split(',').filter(Boolean));
			const fresh = sermons.filter((s) => !seen.has(s.id));
			for (const s of fresh.slice(0, 3)) {
				const title = cleanEventText(s.title);
				if (!title) continue;
				out.push({
					key: eventKey('sermon-up', s.id),
					kind: 'sermon-up',
					room: 'leaders',
					text: cleanEventText(`A new sermon is up on Subsplash: ${title}.`),
					href: '/watch',
					at
				});
			}
			if (fresh.length)
				await setState(ctx.db, SEEN_KEY, packIds([...fresh.map((s) => s.id), ...seen]), ctx.now);
		}

		const now = ctx.now.getTime();
		for (const l of results) {
			if (l.kind !== 'live' || !l.starts_at) continue;
			const start = Date.parse(l.starts_at);
			if (Number.isNaN(start) || start > now || now - start > LIVE_WINDOW_MS) continue;
			const title = cleanEventText(l.title);
			out.push({
				key: eventKey('live-now', l.id, l.starts_at),
				kind: 'live-now',
				room: 'crew',
				text: cleanEventText(
					title ? `${title} has started on Subsplash.` : 'The live stream has started on Subsplash.'
				),
				href: '/watch',
				at
			});
		}
		return out;
	} catch {
		return [];
	}
};

/** Ids joined by commas, newest first, kept under the state value's size limit. */
function packIds(ids: string[]): string {
	const out: string[] = [];
	let len = 0;
	for (const id of new Set(ids)) {
		if (len + id.length + 1 > SEEN_MAX_CHARS) break;
		out.push(id);
		len += id.length + 1;
	}
	return out.join(',');
}
