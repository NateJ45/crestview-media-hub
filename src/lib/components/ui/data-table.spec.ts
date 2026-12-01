import { describe, expect, it } from 'vitest';
import {
	cellText,
	formatDate,
	formatNumber,
	initialOf,
	isBlank,
	nextSort,
	phoneRole,
	primaryKey,
	sortRows,
	type Column
} from './data-table.js';

type Row = { name: string; n: number | null; day: string | null };
const rows: Row[] = [
	{ name: 'Sam', n: 12, day: '2026-12-07' },
	{ name: 'pat', n: 3, day: '2026-11-23' },
	{ name: 'Jordan', n: null, day: null },
	{ name: 'Alex', n: 3, day: '2026-11-30' }
];
const name: Column<Row> = { key: 'name', label: 'Name', sortable: true };
const num: Column<Row> = { key: 'n', label: 'Count', type: 'number' };
const day: Column<Row> = { key: 'day', label: 'Day', type: 'date' };

describe('sortRows', () => {
	it('sorts text ignoring case', () => {
		expect(sortRows(rows, name, 'asc').map((r) => r.name)).toEqual([
			'Alex',
			'Jordan',
			'pat',
			'Sam'
		]);
		expect(sortRows(rows, name, 'desc').map((r) => r.name)).toEqual([
			'Sam',
			'pat',
			'Jordan',
			'Alex'
		]);
	});
	it('sorts numbers numerically, empty last both ways, ties keep their order', () => {
		expect(sortRows(rows, num, 'asc').map((r) => r.name)).toEqual(['pat', 'Alex', 'Sam', 'Jordan']);
		expect(sortRows(rows, num, 'desc').map((r) => r.name)).toEqual([
			'Sam',
			'pat',
			'Alex',
			'Jordan'
		]);
	});
	it('sorts dates by calendar day', () => {
		expect(sortRows(rows, day, 'asc').map((r) => r.name)).toEqual(['pat', 'Alex', 'Sam', 'Jordan']);
	});
	it('does not change the input, and returns it as is without a column', () => {
		const copy = [...rows];
		sortRows(rows, name, 'asc');
		expect(rows).toEqual(copy);
		expect(sortRows(rows, undefined, 'asc')).toEqual(rows);
	});
	it('reads numbers inside text naturally', () => {
		const c: Column<{ v: string }> = { key: 'v', label: 'V' };
		const r = [{ v: 'Room 10' }, { v: 'Room 2' }];
		expect(sortRows(r, c, 'asc').map((x) => x.v)).toEqual(['Room 2', 'Room 10']);
	});
});

describe('nextSort', () => {
	it('goes asc, desc, asc and restarts on a new column', () => {
		const a = nextSort(null, 'name');
		expect(a).toEqual({ key: 'name', dir: 'asc' });
		const b = nextSort(a, 'name');
		expect(b).toEqual({ key: 'name', dir: 'desc' });
		expect(nextSort(b, 'name')).toEqual({ key: 'name', dir: 'asc' });
		expect(nextSort(b, 'n')).toEqual({ key: 'n', dir: 'asc' });
	});
});

describe('formatting', () => {
	it('formats a date-only string as that day in any time zone', () => {
		expect(formatDate('2026-11-23')).toBe('Mon, Nov 23');
		expect(formatDate(null)).toBe('');
		expect(formatDate('nonsense')).toBe('nonsense');
	});
	it('formats numbers with grouping', () => {
		expect(formatNumber(1234)).toBe('1,234');
		expect(formatNumber(null)).toBe('');
	});
	it('cellText follows the column type', () => {
		expect(cellText(rows[0], num)).toBe('12');
		expect(cellText(rows[0], day)).toBe('Mon, Dec 7');
		expect(cellText(rows[0], name)).toBe('Sam');
		expect(cellText(rows[2], num)).toBe('');
	});
	it('takes the first letter for an avatar', () => {
		expect(initialOf('sam')).toBe('S');
		expect(initialOf('  Pat Lee')).toBe('P');
		expect(initialOf('')).toBe('?');
	});
});

describe('primaryKey', () => {
	const cols: Column<Row>[] = [
		{ key: 'name', label: 'Name' },
		{ key: 'day', label: 'Day', role: 'primary' },
		{ key: 'n', label: 'Count', role: 'secondary' }
	];
	it('prefers the column marked primary', () => {
		expect(primaryKey(cols)).toBe('day');
	});
	it('falls back to the first column that is not actions', () => {
		expect(primaryKey([{ key: 'a', label: 'A', type: 'actions' }, cols[0]])).toBe('name');
		expect(primaryKey([])).toBeUndefined();
	});
});

describe('phone rows', () => {
	it('treats empty text, dates and numbers as blank, never actions', () => {
		const jordan = rows[2];
		expect(isBlank(jordan, num)).toBe(true);
		expect(isBlank(jordan, day)).toBe(true);
		expect(isBlank(jordan, name)).toBe(false);
		expect(isBlank(jordan, { key: 'x', label: 'Edit', type: 'actions' })).toBe(false);
		expect(isBlank({ ...jordan, name: '   ' }, name)).toBe(true);
	});
	it('never calls a custom cell blank; reads job cells through their hook', () => {
		const custom: Column<Row> = { key: 'c', label: 'C', type: 'custom' };
		expect(isBlank(rows[0], custom)).toBe(false);
		expect(isBlank(rows[0], { ...custom, phoneHide: () => true })).toBe(false);
		expect(isBlank(rows[0], { key: 'j', label: 'Job', type: 'job', job: () => null })).toBe(true);
		expect(isBlank(rows[0], { key: 'j', label: 'Job', type: 'job', job: () => 'sound' })).toBe(
			false
		);
	});
	it('gives unmarked columns meta in a roled table and detail otherwise', () => {
		expect(phoneRole(name, true)).toBe('meta');
		expect(phoneRole(name, false)).toBe('detail');
		expect(phoneRole({ ...name, role: 'status' }, false)).toBe('status');
	});
});
