import { describe, expect, it } from 'vitest';
import { placeWords, snippetOf } from './chat.js';

describe('chat preview words', () => {
	it('drops format marks and keeps a spoiler covered', () => {
		expect(snippetOf('the **cable** is ||behind the desk||')).toBe('the cable is (spoiler)');
	});

	it('says "an AV room" and "a Creative room"', () => {
		expect(placeWords({ kind: 'custom', team: 'av' })).toBe('in an AV room');
		expect(placeWords({ kind: 'custom', team: 'creative' })).toBe('in a Creative room');
	});
});
