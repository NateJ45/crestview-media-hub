// "Music" on My Schedule (docs/FEATURE-RULES.md "Music files"): how many charts, lyrics, recordings
// and links are on each date this person sings or plays in the next eight weeks. Counts only; the
// date's page shows them, and opening one is checked again there.
import { countMusic } from '#lib/music.js';
import { targetsOf } from '#lib/order-targets.js';
import { editorKey } from '#lib/service-order-edit.js';
import { addDays, servicesInRange } from './db.js';
import { musicOn, servesAt } from './music-store.js';

export async function homeMusic(
	db: D1Database,
	person: string,
	today: string
): Promise<Record<string, number>> {
	if (!person) return {};
	const rows = await servicesInRange(db, today, addDays(today, 55));
	const on = [...(await musicOn(db, rows, false))].filter(([, m]) => countMusic(m));
	// Most people on most days: nothing to look any further for.
	if (!on.length) return {};
	const targets = targetsOf(rows);
	const mine = await servesAt(db, [person], targets);
	const dates = new Map(targets.map((t) => [editorKey(t.serviceId, t.service), t.date]));
	const files = new Map<string, Set<string>>();
	for (const [key, m] of on) {
		const date = dates.get(key);
		if (!date || !mine.has(key)) continue;
		const ids = files.get(date) ?? new Set<string>();
		for (const f of [...m.whole, ...Object.values(m.items).flat()]) ids.add(f.id);
		files.set(date, ids);
	}
	return Object.fromEntries([...files].map(([date, ids]) => [date, ids.size]));
}
