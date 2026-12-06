import { describe, expect, it } from 'vitest';
import { viewParam } from './view-param.js';

const at = (search: string) => new URL(`https://hub.example/my/shoots${search}`);
const TABS = ['upcoming', 'mine', 'past'] as const;

describe('viewParam', () => {
	it('reads an allowed view', () => {
		expect(viewParam(at('?tab=mine'), 'tab', TABS, 'upcoming')).toBe('mine');
	});
	it('falls back when the param is missing, empty or unknown', () => {
		expect(viewParam(at(''), 'tab', TABS, 'upcoming')).toBe('upcoming');
		expect(viewParam(at('?tab='), 'tab', TABS, 'upcoming')).toBe('upcoming');
		expect(viewParam(at('?tab=routines'), 'tab', TABS, 'upcoming')).toBe('upcoming');
		expect(viewParam(at('?tab=__proto__'), 'tab', TABS, 'upcoming')).toBe('upcoming');
	});
	it('leaves other params alone', () => {
		expect(viewParam(at('?id=7&tab=past'), 'tab', TABS, 'upcoming')).toBe('past');
		expect(viewParam(at('?view=mine'), 'tab', TABS, 'upcoming')).toBe('upcoming');
	});
	it('a view only some people get is left out of the list', () => {
		const leader = false;
		const allowed = leader ? ([...TABS, 'routines'] as const) : TABS;
		expect(viewParam(at('?tab=routines'), 'tab', allowed, 'upcoming')).toBe('upcoming');
	});
});
