// The words a coordinator reads before a sign-off or a Training board move: what the person
// becomes on the Training tab and what that changes for them. Pure, so the rules are tested.
// The level that results is NOT decided here: sign-offs use `matrixAfterSignOff` (the same
// function the server uses), board moves use the stage they are moved to. Only first names.
import { matrixAfterSignOff, signedOff, type StepKind } from './training-paths.js';

/** The first word of a rota name ("Pat S." gives "Pat"). */
export const firstName = (name: string) => name.trim().split(/\s+/)[0] || name;

const UP = 'This only goes up.';
const SAW = 'Only sign off what you saw.';
const TRAINED_EFFECT = 'and will appear on cover lists and in offers for it';

/** What the Training tab shows for each result, in the words the page uses. */
const WORD = { Trained: 'Trained', Training: 'Learning' } as const;

/** "Pat becomes Trained on Camera and will appear on cover lists and in offers for it." */
function becomes(person: string, job: string, to: 'Trained' | 'Training'): string {
	const who = firstName(person);
	return to === 'Trained'
		? `${who} becomes Trained on ${job} ${TRAINED_EFFECT}.`
		: `${who} becomes Learning on ${job} on the Training tab.`;
}

/**
 * The sentence in the sign-off sheet. `level` is what the Training tab says now. It says
 * "becomes Trained" only when this step really moves the tab there; when the tab already
 * holds that level (or the step never moves it) it says so and names no change.
 */
export function signOffEffect(input: {
	person: string;
	job: string;
	level: string;
	kind: StepKind;
}): string {
	const { person, job, level, kind } = input;
	if (!signedOff(kind)) return SAW;
	const to = matrixAfterSignOff(level, kind);
	if (to) return `${becomes(person, job, to)} ${SAW} ${UP}`;
	const now =
		level.trim() === 'Trained' ? 'Trained' : level.trim() === 'Training' ? 'Learning' : '';
	return now
		? `${firstName(person)} is already ${now} on ${job}, so the Training tab stays as it is. ${SAW}`
		: SAW;
}

/** The sentence in the Training board's move sheet (`to` is the column the card moves to). */
export function boardMoveEffect(input: {
	person: string;
	job: string;
	to: 'learning' | 'trained';
}): string {
	const { person, job, to } = input;
	return `${becomes(person, job, to === 'trained' ? 'Trained' : 'Training')} ${UP}`;
}

/** The word on the board's confirm button: "Yes, mark Trained" or "Yes, mark Learning". */
export const boardConfirmLabel = (to: 'learning' | 'trained') =>
	`Yes, mark ${WORD[to === 'trained' ? 'Trained' : 'Training']}`;

/** The toast after a sign-off: "Signed off Step 3 for Pat". */
export const signedOffWords = (stepNumber: number, person: string) =>
	`Signed off Step ${stepNumber} for ${firstName(person)}`;
