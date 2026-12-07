// How the home cards sit on the 12-column grid. Pure, so the balance is testable: cards go into
// rows in the order `modulesFor` gives (DOM order is visual order, never a dense grid), a row
// is filled to 12 columns, and a lone card takes the whole row. The greeting is the page
// header above the grid, so it has no cell. Later modules add a line to `CELLS`.
//
// Tucking (1280px up): today's reading is a tall card, and the short card beside it used to
// leave a hollow under itself while the next short cards each took a full-width row for one
// line. So the short cards that follow that pair are tucked under the short one: the page draws
// that short card and its tucked ones as ONE column (a stack) beside the reading. Every card
// keeps its own height (polish 2026-12-05: stretching them left blank lower halves), so a short
// column ends short. Below 1280px the stack dissolves and the cards sit in DOM order.
import type { HomeModule } from './types.js';

export type Cell = {
	/** Which piece of a module this is (`next` has up to three: ticket, later, needs). */
	key: string;
	/** Preferred columns from 1280px. */
	want: number;
	/** Preferred columns from 640 to 1279px (6 = two across, 12 = alone). */
	tablet: number;
};
export type PlacedCell = Cell & {
	d: number;
	t: number;
	/** Rows this card spans from 1280px (1 unless short cards are tucked beside it). */
	rows: number;
	/** Tucked under the short card of the row above, beside the tall one (1280px up). */
	tucked: boolean;
	/** Heads a tucked column (1280px up): how many tucked cards follow it in the stack. */
	stack: number;
};

/** Short cards: a heading and a row or two. They may sit under one another in one column. */
const SHORT = new Set(['resume', 'new-since', 'chat', 'help']);
/** How many short cards may be tucked beside the reading at most. */
const MAX_TUCK = 2;

export type LayoutFlags = {
	/** The later Sundays, notes or path row have something to draw. */
	hasLater: boolean;
	/** Cover asks or open jobs have something to draw. */
	hasNeeds: boolean;
	/** How many parts today's reading draws (prayer, devotion, catechism...): its height, in
	 *  effect. One part is a short card, so nothing is tucked beside it. Default 0. */
	faithParts?: number;
};

/** Fill rows of 12 in order; a row short of 12 stretches its cards by their weights. */
function fit(cells: Cell[], pick: (c: Cell) => number): number[] {
	const rows: number[][] = [];
	let cur: number[] = [];
	let sum = 0;
	cells.forEach((c, i) => {
		const w = pick(c);
		if (sum + w > 12 && cur.length) {
			rows.push(cur);
			cur = [];
			sum = 0;
		}
		cur.push(i);
		sum += w;
	});
	if (cur.length) rows.push(cur);
	const out: number[] = cells.map(() => 12);
	for (const row of rows) {
		if (row.length === 1) continue;
		const total = row.reduce((a, i) => a + pick(cells[i]), 0);
		let left = 12;
		row.forEach((i, k) => {
			const span =
				k === row.length - 1 ? left : Math.max(3, Math.round((pick(cells[i]) * 12) / total));
			out[i] = span;
			left -= span;
		});
	}
	return out;
}

export function cellsFor(modules: readonly HomeModule[], flags: LayoutFlags): PlacedCell[] {
	const cells: Cell[] = [];
	for (const m of modules) {
		switch (m.id) {
			case 'shoot-day':
				// The shoot-day lead: the full width, right under the greeting.
				cells.push({ key: 'shoot-day', want: 12, tablet: 12 });
				break;
			case 'sunday-eve':
			case 'sunday-arrive':
			case 'sunday-during':
			case 'sunday-after':
				// Sunday mode leads the page, the full width: it is one console panel.
				cells.push({ key: 'sunday', want: 12, tablet: 12 });
				break;
			case 'next': {
				// Folded ticket (on duty that morning): only the cover asks and open jobs stay.
				if (m.view.kind === 'next' && m.view.fold === 'ticket') {
					if (flags.hasNeeds) cells.push({ key: 'needs', want: 12, tablet: 12 });
					break;
				}
				cells.push({ key: 'ticket', want: flags.hasLater ? 7 : 12, tablet: 12 });
				if (flags.hasLater) cells.push({ key: 'later', want: 5, tablet: 12 });
				if (flags.hasNeeds) cells.push({ key: 'needs', want: 12, tablet: 12 });
				break;
			}
			case 'creative':
				cells.push({ key: 'creative', want: 12, tablet: 12 });
				break;
			case 'places':
				// The tiles lay themselves out inside: the cell is always the full width.
				cells.push({ key: 'places', want: 12, tablet: 12 });
				break;
			case 'resume':
				cells.push({ key: 'resume', want: 5, tablet: 6 });
				break;
			case 'new-since':
				cells.push({ key: 'new-since', want: 5, tablet: 6 });
				break;
			case 'chat':
				cells.push({ key: 'chat', want: 5, tablet: 6 });
				break;
			case 'pray':
				// Beside Today's faith: 5 + 7 from 1280px, the full width on a tablet.
				cells.push({ key: 'pray', want: 5, tablet: 12 });
				break;
			case 'faith':
				cells.push({ key: 'faith', want: 6, tablet: 6 });
				break;
			case 'team-week':
				cells.push({ key: 'team-week', want: 7, tablet: 6 });
				break;
			case 'note':
				// A banner or a one-line fold: across the page, never a half card.
				cells.push({ key: 'note', want: 12, tablet: 12 });
				break;
			case 'invite':
				// One or two invitations side by side inside one cell.
				cells.push({ key: 'invite', want: 12, tablet: 12 });
				break;
			case 'together':
				cells.push({ key: 'together', want: 12, tablet: 12 });
				break;
			case 'help':
				// One row: it pairs with the card before it when that leaves room, tucks beside the
				// reading, or is a slim strip across the page. Never a tall card with a row in it.
				cells.push({ key: 'help', want: 6, tablet: 6 });
				break;
			case 'set-up':
				cells.push({ key: 'set-up', want: 12, tablet: 12 });
				break;
			default:
				break; // greeting is the header; resume (4b) adds a case here
		}
	}
	const t = fit(cells, (c) => c.tablet);
	// Which cards tuck: the short ones straight after a [short, reading] pair, as many as the
	// reading has parts to stand beside (never more than MAX_TUCK).
	const room = Math.min(MAX_TUCK, Math.max(0, (flags.faithParts ?? 0) - 1));
	const tucked = cells.map(() => false);
	let host = -1;
	let count = 0;
	const first = fit(cells, (c) => c.want);
	cells.forEach((c, i) => {
		if (c.key !== 'faith' || i === 0 || room === 0) return;
		const pair = SHORT.has(cells[i - 1].key) && first[i - 1] + first[i] === 12;
		if (!pair) return;
		for (let k = i + 1; k < cells.length && count < room && SHORT.has(cells[k].key); k++) {
			tucked[k] = true;
			host = i;
			count++;
		}
	});
	const loose = cells.filter((_, i) => !tucked[i]);
	const fitted = fit(loose, (c) => c.want);
	let n = 0;
	const d = cells.map((_, i) => (tucked[i] ? 0 : fitted[n++]));
	if (host > 0) for (let i = 0; i < cells.length; i++) if (tucked[i]) d[i] = d[host - 1];
	return cells.map((c, i) => ({
		...c,
		d: d[i],
		t: t[i],
		rows: i === host ? count + 1 : 1,
		tucked: tucked[i],
		stack: host > 0 && i === host - 1 ? count : 0
	}));
}
