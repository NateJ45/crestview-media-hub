// Does a search read like a question, or a problem, rather than a word or two? Then "Ask the
// hub" answers it at the top without a second press (docs/SEARCH.md "Answer first"). Pure,
// shared by the results page and the palette. A wrong "yes" costs one counted question; a
// wrong "no" leaves the "Get an answer" button, so this leans towards short, plain rules.
import { symptomIn } from './text.js';

/** Words a question or a request for help starts with. */
const OPENERS = new Set(
	(
		'how what whats why where wheres when who whos which can cant could should do does did ' +
		'is isnt are arent will wont was help explain need'
	).split(' ')
);

/** The fewest words before a question-looking search is asked: "how" alone is not a question. */
export const QUESTION_MIN_WORDS = 3;
/** This many words or more reads as a sentence, whatever it starts with. */
export const SENTENCE_WORDS = 5;

export function isQuestion(raw: string): boolean {
	const q = raw.trim().toLowerCase();
	if (q.length < 6) return false;
	const words = q
		.replace(/[’']/g, '')
		.split(/[^a-z0-9]+/)
		.filter(Boolean);
	if (words.length < 2) return false;
	if (q.endsWith('?')) return true;
	if (symptomIn(q)) return true;
	if (words.length >= SENTENCE_WORDS) return true;
	if (words.length < QUESTION_MIN_WORDS) return false;
	if (OPENERS.has(words[0])) return true;
	// "i cant hear the pastor", "my mic keeps cutting out"
	return words[0] === 'i' || words[0] === 'my';
}
