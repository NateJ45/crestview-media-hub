// A month as rows of seven days, and the words for it. On its own, so a page that only draws a month
// of dates (`MonthDots`) does not carry the rest of My Schedule's helpers (`home/my-home.ts`).

/** What a day wears: on, waiting for an answer, or away. */
export type Mark = 'on' | 'wait' | 'away';

export interface MonthCell {
	/** yyyy-MM-dd, or null for a blank before the 1st. */
	date: string | null;
	day: number;
	mark: Mark | null;
	today: boolean;
}

/** One month as Sunday-first rows of seven; `ym` is "2026-12". */
export function monthGrid(ym: string, marked: Map<string, Mark>, today: string): MonthCell[][] {
	const [y, mo] = ym.split('-').map(Number);
	const first = new Date(Date.UTC(y, mo - 1, 1, 12));
	const lead = first.getUTCDay();
	const days = new Date(Date.UTC(y, mo, 0, 12)).getUTCDate();
	const cells: MonthCell[] = [];
	for (let n = 0; n < lead; n++) cells.push({ date: null, day: 0, mark: null, today: false });
	for (let d = 1; d <= days; d++) {
		const iso = `${ym}-${String(d).padStart(2, '0')}`;
		cells.push({ date: iso, day: d, mark: marked.get(iso) ?? null, today: iso === today });
	}
	while (cells.length % 7) cells.push({ date: null, day: 0, mark: null, today: false });
	const rows: MonthCell[][] = [];
	for (let n = 0; n < cells.length; n += 7) rows.push(cells.slice(n, n + 7));
	return rows;
}

/** "2026-12" shifted by `by` months. */
export function shiftMonth(ym: string, by: number): string {
	const [y, m] = ym.split('-').map(Number);
	const d = new Date(Date.UTC(y, m - 1 + by, 1, 12));
	return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

/** "December 2026" */
export function monthWords(ym: string): string {
	return new Date(`${ym}-01T12:00:00Z`).toLocaleDateString('en-US', {
		month: 'long',
		year: 'numeric',
		timeZone: 'UTC'
	});
}
