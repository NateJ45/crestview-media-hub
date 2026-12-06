import { describe, expect, it } from 'vitest';
import { keepQuery } from './keep-query';

const at = (search: string) => new URL(`https://hub.example/my/social${search}`);

describe('keepQuery', () => {
	it('is the bare action on a page with no query', () => {
		expect(keepQuery(at(''), 'add')).toBe('?/add');
	});
	it('keeps the board and week, and drops the last action', () => {
		expect(keepQuery(at('?/take&account=youth&week=2026-11-30'), 'carry')).toBe(
			'?/carry&account=youth&week=2026-11-30'
		);
	});
});
