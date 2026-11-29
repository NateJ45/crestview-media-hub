// "Which first?": a symptom and four checks. The questions are made from the help cards the
// hub already has (their own first step is the answer), so no booth detail is written here.
import { clampScore, passed, shuffled } from './drills.js';

export interface CardLike {
	slug: string;
	title: string;
	tries: readonly { text: string }[];
}

export interface Question {
	card: string;
	symptom: string;
	options: string[];
	/** Index into options. */
	answer: number;
}

export const QUESTIONS_PER_ROUND = 5;

/**
 * Up to five questions. The right answer is the card's first step; the others are later steps of
 * the same card, then later steps of other cards. A card without enough choices is left out.
 */
export function questionsFrom(cards: readonly CardLike[], seed: number): Question[] {
	const out: Question[] = [];
	for (const card of shuffled(cards, seed)) {
		const first = card.tries[0]?.text.trim();
		if (!first) continue;
		const later = card.tries.slice(1).map((t) => t.text.trim());
		const others = shuffled(
			cards
				.filter((c) => c.slug !== card.slug)
				.flatMap((c) => c.tries.slice(1).map((t) => t.text.trim())),
			seed + 7
		);
		const wrong = [...new Set([...later, ...others])].filter((t) => t && t !== first).slice(0, 3);
		if (wrong.length < 3) continue;
		const options = shuffled([first, ...wrong], seed + out.length + 3);
		out.push({ card: card.slug, symptom: card.title, options, answer: options.indexOf(first) });
		if (out.length === QUESTIONS_PER_ROUND) break;
	}
	return out;
}

/** One entry per question: how many picks it took. */
export function scoreQuestions(picks: readonly number[]) {
	const score = picks.length
		? clampScore(picks.reduce((n, t) => n + (t === 1 ? 100 : t === 2 ? 40 : 0), 0) / picks.length)
		: 0;
	return { score, clean: picks.length > 0 && picks.every((t) => t === 1), passed: passed(score) };
}
