import { describe, expect, it } from 'vitest';
import {
	CHIP,
	narrow,
	rowState,
	STATUS_OPTIONS,
	type ListGroup,
	type ListRowData
} from './content-list.js';
import { sem } from './semantics.js';

describe('rowState', () => {
	it('maps the editors state words, a plan first', () => {
		expect(rowState('live', false)).toBe('live');
		expect(rowState('draft', false)).toBe('draft');
		expect(rowState('live-changes', false)).toBe('changes');
		expect(rowState('live', true)).toBe('scheduled');
		expect(rowState('builtin', false)).toBeNull();
		expect(rowState(null, false)).toBeNull();
	});
	it('draws every state with a semantics key that says the same word', () => {
		for (const o of STATUS_OPTIONS) expect(sem(CHIP[o.value]).label).toBe(o.label);
	});
});

const row = (name: string, hint: string, s: ListRowData['rowState']): ListRowData => ({
	name,
	hint,
	rowState: s
});
const groups: ListGroup<ListRowData>[] = [
	{
		key: 'a',
		label: 'Public pages',
		rows: [row('Pages', 'Everyone sees', 'live'), row('Job words', 'Closing line', 'changes')]
	},
	{ key: 'b', label: 'Emails', rows: [row('Email words', 'Opening and closing', 'draft')] }
];

describe('narrow', () => {
	it('keeps everything with no search and no status', () => {
		expect(narrow(groups, '', '').flatMap((g) => g.rows)).toHaveLength(3);
	});
	it('searches across groups and drops empty ones', () => {
		const r = narrow(groups, 'closing', '');
		expect(r.map((g) => g.key)).toEqual(['a', 'b']);
		expect(narrow(groups, 'email', '').map((g) => g.key)).toEqual(['b']);
	});
	it('narrows by status across groups', () => {
		const r = narrow(groups, '', 'changes');
		expect(r).toHaveLength(1);
		expect(r[0].rows[0].name).toBe('Job words');
	});
	it('needs every typed word', () => {
		expect(narrow(groups, 'job email', '')).toHaveLength(0);
	});
});
