// Pure helpers for DataTable: reading a cell's value, sorting rows, formatting a date and an
// avatar initial. Kept out of the component so they can be tested without a browser.

export type ColumnType =
	'text' | 'person' | 'chip' | 'job' | 'date' | 'number' | 'actions' | 'custom';
export type ChipTone =
	| 'neutral'
	| 'info'
	| 'ok'
	| 'warn'
	| 'bad'
	| 'sound'
	| 'pp'
	| 'stream'
	| 'cam'
	| 'photo'
	| 'video'
	| 'svcC'
	| 'svcT';
export type JobKey = 'sound' | 'pp' | 'stream' | 'cam' | 'photo' | 'video';
export type CellValue = string | number | Date | null | undefined;

export type Column<T> = {
	/** Unique in the table; also the property read from the row when `value` is not given. */
	key: string;
	/** The worded header. Never icon-only. */
	label: string;
	type?: ColumnType;
	/** Read the cell's value from the row (default: `row[key]`). */
	value?: (row: T) => CellValue;
	/** A person's second line (their jobs, a role). */
	sub?: (row: T) => string | null | undefined;
	/** A person's name on the schedule, for their picture, where the cell shows their whole name. */
	face?: (row: T) => string;
	/** A chip's tone. A status tone (ok, warn, info, bad) draws a `StatusChip` with its glyph;
	 *  a neutral or category tone (a job, a service, a kind) draws a plain `Badge`. */
	tone?: (row: T) => ChipTone;
	/** A chip that is a state: its `state-*` key in `semantics.ts`. Wins over `tone`, so the
	 *  same state draws the same glyph, hue and word in every table (M24). */
	state?: (row: T) => string | null | undefined;
	/** A job cell's job colour. */
	job?: (row: T) => JobKey | null | undefined;
	/** Click the header to sort by this column. */
	sortable?: boolean;
	/** Numbers default to the end; everything else to the start. */
	align?: 'start' | 'end';
	/**
	 * Where the cell goes in the phone row (under 720px), the `ListRow` shape:
	 * - `primary`: the title line, which carries the row's link (one per table);
	 * - `status`: one chip at the right of the title line;
	 * - `secondary`: the start of the muted line under the title;
	 * - `meta`: joins that line after it, separated by dots (no label; numbers keep theirs);
	 * - `detail`: a short "label value" line under it, for the few things worth a line;
	 * - `tile`: a small block, label over value, two to a line (a person's job levels);
	 * - `hide`: left out of the phone row (the table keeps it).
	 * In a table where any column has a role, a column with none is `meta`. With no roles at
	 * all the card is label and value lines. Blank cells are always left out of the phone row.
	 */
	role?: Role;
	/**
	 * This person may not see this value: the cell prints the grey words "Not shared with you"
	 * (never a blank, never a lock) at the height of a value, on the phone row too.
	 */
	withheld?: (row: T) => boolean;
	/** Leave this cell out of the phone card when it says nothing (the table keeps it). */
	phoneHide?: (row: T) => boolean;
	/**
	 * The least width of the column in the table, e.g. '9rem', so a wide table scrolls
	 * sideways instead of squeezing a name or a date onto three lines.
	 */
	minWidth?: string;
	/**
	 * Drawn in the table only from 1280px: on a tablet, and beside the sidebar on a small
	 * laptop, the table leaves this column out instead of scrolling sideways. The screen says
	 * the same fact another way there (a second line in the primary cell). Phone rows follow
	 * `role` as ever.
	 */
	wideOnly?: boolean;
	/**
	 * Drawn in the phone row only (under 720px): a one-line summary of what the table spreads
	 * over several columns ("AV leader, Creative member"). The table leaves it out.
	 */
	phoneOnly?: boolean;
};

export type Role = 'primary' | 'secondary' | 'status' | 'meta' | 'detail' | 'tile' | 'hide';

/** The phone role of a column: its own, else `meta` in a roled table, else `detail`. */
export function phoneRole<T>(col: Column<T>, roled: boolean): Role {
	if (col.role) return col.role;
	if (col.type === 'actions') return 'meta';
	return roled ? 'meta' : 'detail';
}

/**
 * Does the cell say nothing? Blank cells are dropped from the phone row and drawn as a faint
 * dash in the table. `custom` and `actions` cells are never blank: a custom cell that can
 * say nothing uses `phoneHide`, which drops it from the phone row only.
 */
export function isBlank<T>(row: T, col: Column<T>): boolean {
	if (col.type === 'actions' || col.type === 'custom') return false;
	if (col.withheld?.(row)) return false;
	if (col.type === 'job') return !col.job?.(row);
	return cellText(row, col).trim() === '';
}

/**
 * The keys of the cells the phone row's muted line drops: it takes `secondary` cells then
 * `meta` cells, each in column order, until it holds `limit` facts. Blank, phone-hidden and
 * actions cells never count. Desktop is untouched.
 */
export function phoneOverflow<T>(
	row: T,
	columns: readonly Column<T>[],
	roles: readonly Role[],
	primary: string | undefined,
	limit: number
): Set<string> {
	const facts = (want: Role) =>
		columns.filter(
			(c, i) =>
				roles[i] === want &&
				c.key !== primary &&
				c.type !== 'actions' &&
				!isBlank(row, c) &&
				!c.phoneHide?.(row)
		);
	const all = [...facts('secondary'), ...facts('meta')];
	return new Set(all.slice(Math.max(0, limit)).map((c) => c.key));
}

/** The column that carries the row's link: the marked one, else the first non-actions column. */
export function primaryKey<T>(columns: readonly Column<T>[]): string | undefined {
	return (columns.find((c) => c.role === 'primary') ?? columns.find((c) => c.type !== 'actions'))
		?.key;
}

export type SortState = { key: string; dir: 'asc' | 'desc' } | null;

export function cellValue<T>(row: T, col: Column<T>): CellValue {
	if (col.value) return col.value(row);
	const v = (row as Record<string, unknown>)[col.key];
	return v === undefined ? null : (v as CellValue);
}

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

/** "Mon, Nov 23": a date-only string is read as that calendar day, never shifted by time zone. */
export function formatDate(v: CellValue): string {
	if (v === null || v === undefined || v === '') return '';
	const dateOnly = typeof v === 'string' && DATE_ONLY.test(v);
	let d: Date;
	if (v instanceof Date) d = v;
	else if (dateOnly) d = new Date(`${v}T00:00:00Z`);
	else d = new Date(v as string | number);
	if (Number.isNaN(d.getTime())) return String(v);
	return new Intl.DateTimeFormat('en-US', {
		weekday: 'short',
		month: 'short',
		day: 'numeric',
		timeZone: dateOnly ? 'UTC' : undefined
	}).format(d);
}

export function formatNumber(v: CellValue): string {
	if (v === null || v === undefined || v === '') return '';
	const n = typeof v === 'number' ? v : Number(v);
	return Number.isFinite(n) ? new Intl.NumberFormat('en-US').format(n) : String(v);
}

/** Display text for a cell by type. */
export function cellText<T>(row: T, col: Column<T>): string {
	const v = cellValue(row, col);
	switch (col.type) {
		case 'date':
			return formatDate(v);
		case 'number':
			return formatNumber(v);
		default:
			return v === null || v === undefined ? '' : v instanceof Date ? formatDate(v) : String(v);
	}
}

function sortKey(v: CellValue, type: ColumnType | undefined): string | number | null {
	if (v === null || v === undefined || v === '') return null;
	if (v instanceof Date) return v.getTime();
	if (type === 'number') {
		const n = Number(v);
		return Number.isFinite(n) ? n : null;
	}
	if (type === 'date') {
		const t = new Date(typeof v === 'string' && DATE_ONLY.test(v) ? `${v}T00:00:00Z` : v).getTime();
		return Number.isNaN(t) ? null : t;
	}
	return String(v);
}

/** A sorted copy. Empty values always sink to the bottom; ties keep their original order. */
export function sortRows<T>(
	rows: readonly T[],
	col: Column<T> | undefined,
	dir: 'asc' | 'desc'
): T[] {
	const indexed = rows.map((row, i) => ({
		row,
		i,
		k: col ? sortKey(cellValue(row, col), col.type) : null
	}));
	if (!col) return indexed.map((x) => x.row);
	const sign = dir === 'asc' ? 1 : -1;
	indexed.sort((a, b) => {
		if (a.k === null && b.k === null) return a.i - b.i;
		if (a.k === null) return 1;
		if (b.k === null) return -1;
		let c: number;
		if (typeof a.k === 'number' && typeof b.k === 'number') c = a.k - b.k;
		else c = String(a.k).localeCompare(String(b.k), 'en', { numeric: true, sensitivity: 'base' });
		return c === 0 ? a.i - b.i : c * sign;
	});
	return indexed.map((x) => x.row);
}

/** Next sort state when a header is clicked: ascending, then descending, then ascending. */
export function nextSort(current: SortState, key: string): SortState {
	if (!current || current.key !== key) return { key, dir: 'asc' };
	return { key, dir: current.dir === 'asc' ? 'desc' : 'asc' };
}

/** The letter shown in an Avatar: the first letter of the name, upper case. */
export function initialOf(name: string): string {
	const m = name.trim().match(/\p{L}/u);
	return m ? m[0].toLocaleUpperCase('en-US') : '?';
}
