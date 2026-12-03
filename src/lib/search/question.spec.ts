// Which searches get an answer at the top without a press (docs/SEARCH.md "Answer first").
import { describe, expect, it } from 'vitest';
import { isQuestion } from './question';

describe('isQuestion', () => {
	it.each([
		'how do I turn on the projector',
		'where are the spare batteries?',
		'what time do I arrive',
		'can I swap my Sunday',
		'who do I tell if the stream drops',
		'the projector is not working',
		'no sound from the pulpit mic',
		"i can't hear the pastor",
		'my laptop wont connect',
		'switch slides on the side screens please',
		'what’s a DCA'
	])('asks for "%s"', (q) => expect(isQuestion(q)).toBe(true));

	it.each([
		'',
		'mic',
		'mic?',
		'projector',
		'sound checklist',
		'how',
		'how to',
		'lyrics',
		'Dec 24',
		'camera guide'
	])('leaves "%s" to the results', (q) => expect(isQuestion(q)).toBe(false));
});
