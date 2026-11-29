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
	/** A chip's tone. */
	tone?: (row: T) => ChipTone;
	/** A job cell's job colour. */
	job?: (row: T) => JobKey | null | undefined;
	/** Click the header to sort by this column. */
	sortable?: boolean;
	/** Numbers default to the end; everything else to the start. */
	align?: 'start' | 'end';
	/**
	 * Phone card layout: the `primary` column is the row's first line (and carries its link);
	 * the `secondary` column is the muted second line. Other columns follow without labels
	 * (numbers keep theirs). With neither marked the card shows label and value lines.
	 */
	role?: 'primary' | 'secondary';
	/** Leave this cell out of the phone card when it says nothing (the table keeps it). */
	phoneHide?: (row: T) => boolean;
};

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
