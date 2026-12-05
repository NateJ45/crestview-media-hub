// "Screens on cue": the slides trainer's Check yourself drill (docs/REFERENCE.md "Slides trainer"). A moment
// from a service and four things you could do; every choice says what the screens would show.
// Questions are typed data in `content/slides-trainer.ts`; scoring is the "Which first?" rule.
import { DRILL_QUESTIONS, type DrillQuestion } from '#lib/content/slides-trainer.js';
import { shuffled } from './drills.js';
export { scoreQuestions as scoreScreens } from './which-first.js';

export const SCREENS_PER_ROUND = 5;

export interface ScreensQuestion extends DrillQuestion {
	/** Index of the right choice in `choices` (after shuffling). */
	right: number;
}

/** Five questions, each with its choices in a repeatable order for this round. */
export function screensRound(
	seed: number,
	questions: readonly DrillQuestion[] = DRILL_QUESTIONS
): ScreensQuestion[] {
	return shuffled(questions, seed)
		.slice(0, SCREENS_PER_ROUND)
		.map((q, i) => {
			const choices = shuffled(q.choices, seed + i * 13 + 5);
			return { ...q, choices, right: choices.findIndex((c) => c.action === q.answer) };
		});
}
