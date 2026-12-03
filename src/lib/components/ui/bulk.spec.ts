import { describe, expect, it } from 'vitest';
import { render } from 'svelte/server';
import BulkBar from './BulkBar.svelte';
import DataTable from './DataTable.svelte';
import FilterBar from './FilterBar.svelte';
import Withheld from './Withheld.svelte';
import { isBlank, phoneOverflow, phoneRole, type Column } from './data-table.js';

type R = { id: number; name: string; a: string; b: string; c: string; phone: string };
const rows: R[] = [
	{ id: 1, name: 'Sam', a: 'Sound', b: 'Sunday 9am', c: 'Lead', phone: 'x' },
	{ id: 2, name: 'Pat', a: '', b: 'Sunday 11am', c: 'Trainee', phone: 'x' }
];
const columns: Column<R>[] = [
	{ key: 'name', label: 'Name', role: 'primary' },
	{ key: 'a', label: 'Job', role: 'secondary' },
	{ key: 'b', label: 'When', role: 'meta' },
	{ key: 'c', label: 'Level', role: 'meta' }
];
const base = { columns, rows, rowKey: (r: R) => r.id, caption: 'People' };

describe('DataTable selectable', () => {
	it('has labelled checkboxes, a select-all and a worded phone button', () => {
		const { body } = render(DataTable<R>, { props: { ...base, selectable: true, selected: [1] } });
		expect(body).toContain('aria-label="Select all"');
		expect(body).toContain('aria-label="Select Sam"');
		expect(body).toContain('aria-label="Select Pat"');
		expect(body.match(/type="checkbox"/g)).toHaveLength(3);
		expect(body).toMatch(/>\s*Select\s*</);
		expect(body).toContain('picked');
	});
	it('draws no boxes or Select button when not selectable', () => {
		const { body } = render(DataTable<R>, { props: base });
		expect(body).not.toContain('type="checkbox"');
		expect(body).not.toMatch(/>\s*Select\s*</);
	});
});

describe('DataTable phoneFacts and withheld', () => {
	const roles = columns.map((c) => phoneRole(c, true));
	it('keeps two facts by default and drops the rest from the phone row only', () => {
		expect([...phoneOverflow(rows[0], columns, roles, 'name', 2)]).toEqual(['c']);
		// A blank cell never counts, so Pat keeps both of the others.
		expect([...phoneOverflow(rows[1], columns, roles, 'name', 2)]).toEqual([]);
		expect([...phoneOverflow(rows[0], columns, roles, 'name', 3)]).toEqual([]);
		const { body } = render(DataTable<R>, { props: base });
		expect(body.match(/phone-hide/g)).toHaveLength(1);
		const wide = render(DataTable<R>, { props: { ...base, phoneFacts: 3 } }).body;
		expect(wide).not.toContain('phone-hide');
	});
	it('takes secondary cells before meta cells whatever the column order', () => {
		const cols: Column<R>[] = [
			columns[0],
			{ key: 'b', label: 'When', role: 'meta' },
			{ key: 'c', label: 'Level', role: 'meta' },
			{ key: 'a', label: 'Job', role: 'secondary' }
		];
		const r = cols.map((c) => phoneRole(c, true));
		expect([...phoneOverflow(rows[0], cols, r, 'name', 2)]).toEqual(['c']);
	});
	it('prints "Not shared with you" for a withheld cell and counts it as a value', () => {
		const cols: Column<R>[] = [columns[0], { ...columns[1], withheld: (r) => r.id === 2 }];
		expect(isBlank(rows[1], cols[1])).toBe(false);
		const { body } = render(DataTable<R>, { props: { ...base, columns: cols } });
		expect(body.match(/Not shared with you/g)).toHaveLength(1);
		expect(body).not.toContain('lock');
	});
	it('Withheld: the dd form for detail lists', () => {
		expect(render(Withheld).body).toMatch(
			/<dd class="withheld[^"]*">Not shared with you(<!---->)?<\/dd>/
		);
		expect(render(Withheld, { props: { dd: false } }).body).toContain('<span');
	});
});

describe('BulkBar', () => {
	const actions = [
		{ label: 'Remove', onselect: () => {}, danger: true },
		{ label: 'Message', onselect: () => {} },
		{ label: 'Export', onselect: () => {} }
	];
	it('says how many are selected, with its own plural', () => {
		const three = render(BulkBar, {
			props: { count: 3, noun: 'person', nouns: 'people', actions, onclear: () => {} }
		}).body;
		expect(three).toContain('3 people selected');
		expect(three).toContain('aria-live="polite"');
		const one = render(BulkBar, {
			props: { count: 1, noun: 'person', nouns: 'people', actions, onclear: () => {} }
		}).body;
		expect(one).toContain('1 person selected');
		const simple = render(BulkBar, {
			props: { count: 2, noun: 'photo', actions, onclear: () => {} }
		}).body;
		expect(simple).toContain('2 photos selected');
	});
	it('shows two actions, then More for the rest', () => {
		const { body } = render(BulkBar, {
			props: { count: 2, noun: 'photo', actions, onclear: () => {} }
		});
		expect(body).toContain('Remove');
		expect(body).toContain('Message');
		expect(body).toContain('More');
		// The third action sits in the More menu, not among the bar's own buttons.
		expect(body).toMatch(/role="menuitem"[\s\S]*Export/);
		expect(body.match(/class="btn /g)).toHaveLength(2);
	});
	it('is hidden at zero and offers "Select all" only below the total', () => {
		const none = render(BulkBar, {
			props: { count: 0, noun: 'person', actions, onclear: () => {} }
		}).body;
		expect(none).not.toContain('selected');
		const some = render(BulkBar, {
			props: {
				count: 3,
				noun: 'person',
				actions,
				onclear: () => {},
				total: 24,
				onselectall: () => {}
			}
		}).body;
		expect(some).toContain('Select all 24');
		const all = render(BulkBar, {
			props: {
				count: 24,
				noun: 'person',
				actions,
				onclear: () => {},
				total: 24,
				onselectall: () => {}
			}
		}).body;
		expect(all).not.toContain('Select all');
	});
});

describe('FilterBar applied, count and trigger', () => {
	const filters = [
		{
			key: 'job',
			label: 'Job',
			any: 'Any job',
			value: 'sound',
			options: [{ value: 'sound', label: 'Sound' }]
		}
	];
	it('draws removable chips, Clear and the count', () => {
		const { body } = render(FilterBar, {
			props: {
				label: 'Filter people',
				filters,
				applied: [{ key: 'job', label: 'Job: Sound', onremove: () => {} }],
				onclear: () => {},
				count: '24 people'
			}
		});
		expect(body).toContain('aria-label="Remove filter: Job: Sound"');
		expect(body).toMatch(/>\s*Clear\s*</);
		expect(body).toContain('24 people');
		expect(body).toMatch(/aria-live="polite"/);
	});
	it('draws no applied row by default, and the chip trigger reads "Filters, 1"', () => {
		const plain = render(FilterBar, { props: { label: 'Filter people', filters } }).body;
		expect(plain).not.toContain('Remove filter');
		expect(plain).toContain('Filter (1)');
		const chip = render(FilterBar, {
			props: { label: 'Filter people', filters, trigger: 'chip' }
		}).body;
		expect(chip).toContain('Filters, 1');
		expect(chip).not.toContain('Filter (1)');
	});
});
