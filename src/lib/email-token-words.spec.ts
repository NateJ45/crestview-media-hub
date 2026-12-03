import { describe, expect, it } from 'vitest';
import { EMAIL_TOKENS } from './email-templates.js';
import { tokenWord, withToken } from './email-token-words.js';

describe('tokenWord', () => {
	it('words the known tokens', () => {
		expect(tokenWord('{firstName}')).toBe('First name');
		expect(tokenWord('{date}')).toBe('Sunday');
		expect(tokenWord('{month}')).toBe('Month');
	});
	it('words an unknown token in plain letters, never braces', () => {
		expect(tokenWord('{roomName}')).toBe('Room name');
	});
	it('has a plain word for every token any email uses', () => {
		for (const list of Object.values(EMAIL_TOKENS))
			for (const t of list) expect(tokenWord(t.token)).not.toMatch(/[{}]/);
	});
});

describe('withToken', () => {
	it('adds a space only when needed', () => {
		expect(withToken('', '{date}')).toBe('{date}');
		expect(withToken('Hi', '{firstName}')).toBe('Hi {firstName}');
		expect(withToken('Hi ', '{firstName}')).toBe('Hi {firstName}');
	});
});
