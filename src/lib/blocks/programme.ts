// Pure pieces of the Worship page's programme blocks (public lift step 11): the running order's
// rows with their live time and room, and the line-ups' Try links. No DOM, so it can be tested.
import type { Lineup, OrderRow } from './types';

export type ServiceTime = { name: string; time: string; room?: string };

/** A row ready to draw: the time (or moment) on the left, the title, a line, and the room when a service is named. */
export type OrderLine = { when: string; title: string; text: string; room: string };

/** "9:00" before "11:00": the earlier service is the first, whatever the rota calls it. */
const minutes = (t: string) => {
	const m = /^(\d{1,2}):(\d{2})/.exec(t.trim());
	return m ? Number(m[1]) * 60 + Number(m[2]) : Number.MAX_SAFE_INTEGER;
};

/**
 * The rows of the running order. A row that names a service (`first` is the earlier one, `second`
 * the later) takes its time and room from the rota and is left out when that service is not there,
 * so a page never shows a time a leader typed and the rota later changed. Other rows say their own
 * `when`.
 */
export function orderLines(rows: OrderRow[], services: ServiceTime[]): OrderLine[] {
	const sorted = [...services].sort((a, b) => minutes(a.time) - minutes(b.time));
	const out: OrderLine[] = [];
	for (const r of rows) {
		if (!r.service) {
			out.push({ when: r.when, title: r.title, text: r.text, room: '' });
			continue;
		}
		const s = sorted[r.service === 'first' ? 0 : 1];
		if (!s) continue;
		out.push({ when: `Sunday ${s.time}`, title: r.title, text: r.text, room: s.room ?? '' });
	}
	return out;
}

/** Where a line-up's button goes: the Try form with the Worship team and that choice picked. */
export const lineupHref = (tryHref: string, job: Lineup['job']) =>
	`${tryHref}?team=worship&job=${job}`;
