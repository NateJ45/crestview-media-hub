// How the home cards sit on the 12-column grid. Pure, so the balance is testable: cards go into
// rows in the order `modulesFor` gives (DOM order is visual order, never a dense grid), a row
// is filled to 12 columns, and a lone card takes the whole row. The greeting is the page
// header above the grid, so it has no cell. Later modules add a line to `CELLS`.
import type { HomeModule } from './types.js';

export type Cell = {
	/** Which piece of a module this is (`next` has up to three: ticket, later, needs). */
	key: string;
	/** Preferred columns from 1280px. */
	want: number;
	/** Preferred columns from 640 to 1279px (6 = two across, 12 = alone). */
	tablet: number;
};
export type PlacedCell = Cell & { d: number; t: number };

export type LayoutFlags = {
	/** The later Sundays, notes or path row have something to draw. */
	hasLater: boolean;
	/** Cover asks or open jobs have something to draw. */
	hasNeeds: boolean;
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
				cells.push({ key: 'faith', want: 7, tablet: 12 });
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
				// A slim strip across the page, never a tall card with a row in it.
				cells.push({ key: 'help', want: 12, tablet: 12 });
				break;
			case 'set-up':
				cells.push({ key: 'set-up', want: 12, tablet: 12 });
				break;
			default:
				break; // greeting is the header; resume (4b) adds a case here
		}
	}
	const d = fit(cells, (c) => c.want);
	const t = fit(cells, (c) => c.tablet);
	return cells.map((c, i) => ({ ...c, d: d[i], t: t[i] }));
}
