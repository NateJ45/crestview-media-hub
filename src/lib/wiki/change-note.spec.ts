import { describe, expect, it } from 'vitest';
import { changeNote } from './change-note';

const words = (body: string, title = 'Sound desk', summary = 'How to start') => ({
	title,
	summary,
	body
});
const BODY = 'Hello.\n\n## Turning it on\n\nSwitch it on.\n\n## Levels\n\n- Speak';

describe('changeNote', () => {
	it('is empty when nothing changed', () => {
		expect(changeNote(words(BODY), words(BODY))).toBe('');
		expect(changeNote(words(BODY), words(BODY.replace(/\n/g, '\r\n')))).toBe('');
	});
	it('names the part that changed', () => {
		expect(changeNote(words(BODY), words(BODY.replace('Switch it', 'Turn it')))).toBe(
			'Changed "Turning it on"'
		);
		expect(changeNote(words(BODY), words(BODY.replace('Hello', 'Hi')))).toBe('Changed the opening');
	});
	it('says what was added and taken out', () => {
		expect(changeNote(words(BODY), words(`${BODY}\n\n## Packing up\n\nSwitch it off.`))).toBe(
			'Added "Packing up"'
		);
		expect(changeNote(words(BODY), words('Hello.\n\n## Levels\n\n- Speak'))).toBe(
			'Removed "Turning it on"'
		);
	});
	it('joins two or three and counts more', () => {
		const after = words(BODY.replace('Hello', 'Hi'), 'The sound desk');
		expect(changeNote(words(BODY), after)).toBe('Changed the title, changed the opening');
		const many = words(BODY.replace('Hello', 'Hi').replace('Speak', 'Sing'), 'The desk', 'Start');
		expect(changeNote(words(BODY), many)).toBe('Changed 4 parts');
	});
	it('does not read a heading inside code', () => {
		const code = 'Look:\n\n```\n# not a heading\n```';
		expect(changeNote(words(code), words(code.replace('not a', 'still not a')))).toBe(
			'Changed the opening'
		);
	});
	it('stays short', () => {
		const long = `## ${'word '.repeat(60)}\n\nText`;
		expect(changeNote(words(''), words(long)).length).toBeLessThanOrEqual(200);
	});
});
