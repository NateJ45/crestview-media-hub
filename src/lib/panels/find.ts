// "Find it" (docs/REFERENCE.md "Panel trainers", DESIGN.md "Panel trainers"): the panel trainers'
// Check yourself mode, the practice drill `find-on-panel`. A prompt names a job in plain words,
// as a volunteer meets it on a Sunday, and the learner finds the control on the picture or in the
// list. Original situations in our own words. Pure: no bindings, no clock, no Math.random (a
// round is repeatable from its seed). The words stay under the panel's "Being checked" mark.
import { clampScore, passed, shuffled } from '#lib/practice/drills.js';
import { controlOf, type Panel } from './index.js';

export interface FindPrompt {
	/** Stable id (kept if the wording changes). */
	id: string;
	/** The situation, one sentence. */
	situation: string;
	/** Control ids that count as right; the first is the one shown. */
	answers: readonly string[];
	/** One sentence shown after answering. */
	why: string;
}

const p = (id: string, situation: string, answers: string[], why: string): FindPrompt => ({
	id,
	situation,
	answers,
	why
});

/** The prompts for each panel, by panel id. */
export const FIND_PROMPTS: Readonly<Record<string, readonly FindPrompt[]>> = {
	'atem-sdi-pro-iso': [
		p(
			'next-shot',
			'Input 2 is the shot you want next, but nobody watching the stream should see it yet.',
			['prv-2'],
			'The Preview row lines a shot up for next without putting it on the stream.'
		),
		p(
			'take-now',
			'The next shot is lined up on the preview and the song starts. You want it on the stream this instant, with no fade.',
			['cut'],
			'Cut swaps preview and program at once. It is the everyday take.'
		),
		p(
			'take-gently',
			'A quiet song begins and you want the shot to change softly, over a second or two.',
			['auto'],
			'Auto makes the same swap with the chosen transition, so a dissolve feels gentle.'
		),
		p(
			'finish',
			'The service is over and the stream should finish by fading out to black.',
			['ftb'],
			'Fade to black takes the whole picture down smoothly. Press it again to bring the picture back.'
		),
		p(
			'plain-dissolve',
			'Auto has started sliding the shots across the screen, and you want the calm dissolve back.',
			['style-mix'],
			'The style buttons only choose what Auto does. Mix is the plain dissolve.'
		),
		p(
			'caption-off',
			'A name caption is on the stream and the speaker has finished. You want it gone right now.',
			['key-air'],
			'Key on air puts the graphic on or off the stream straight away, without a transition.'
		),
		p(
			'caption-with-shot',
			'You want the next caption to arrive together with the next shot change.',
			['key-next'],
			'Key on next transition includes the graphic in the next Cut or Auto.'
		),
		p(
			'start-recording',
			'The service is about to begin and you need to save a recording of it.',
			['record'],
			'Record starts the saving. Start it early so the opening is not missed.'
		),
		p(
			'go-live',
			'It is stream time and viewers are waiting. Send the picture out.',
			['stream'],
			'Stream starts sending the program out to the streaming service.'
		),
		p(
			'echo',
			'Viewers hear an echo because the same sound arrives through input 3 and from elsewhere.',
			['aud-on-3'],
			'Turning off the audio of an input you do not need stops the same sound being doubled.'
		),
		p(
			'too-loud',
			'Everything on the stream sounds too loud to viewers, though each input on its own looks fine.',
			['aud-master'],
			'The master level sets the loudness of the whole stream mix, so it fixes every input at once.'
		),
		p(
			'one-quiet',
			'On the stream, the voice on input 1 is quiet next to the rest, and nothing else needs to change.',
			['aud-level-1'],
			"An input's own level changes just that input in the stream mix."
		),
		p(
			'check-running',
			'You want a quick look to confirm the unit shows the stream and the recording as running.',
			['status'],
			'The status display shows what the unit is doing: the source on air, and whether it records or streams.'
		),
		p(
			'see-all',
			'You want every shot on the monitor at once, with program and preview marked.',
			['out-multiview'],
			'The multiview output shows a grid of every source, which is what the person at the switcher watches.'
		),
		p(
			'wrong-shot',
			'The wrong camera is on air and you want input 1 on the stream this instant, with no time to line anything up.',
			['pgm-1'],
			'A Program button puts that input on air at once. It is the fast fix, and it is seen by everyone.'
		),
		p(
			'no-leave',
			'The unit looks fine but the stream will not leave the building.',
			['port-network'],
			'The network cable carries the stream out. A loose or missing cable stops it even when the unit looks right.'
		),
		p(
			'no-record',
			'Recording will not start, and you suspect the drive is not plugged in.',
			['port-drive'],
			'The recording drive plugs into its own socket. If it is out, full or not seen, nothing can be saved.'
		)
	]
};

export const promptsFor = (panelId: string): readonly FindPrompt[] => FIND_PROMPTS[panelId] ?? [];

export const PROMPTS_PER_ROUND = 6;

/**
 * One round: up to six prompts, drawn so that no control is a right answer twice. The same seed
 * always gives the same round.
 */
export function buildRound(panelId: string, seed: number, size = PROMPTS_PER_ROUND): FindPrompt[] {
	const out: FindPrompt[] = [];
	const used = new Set<string>();
	for (const q of shuffled(promptsFor(panelId), seed)) {
		if (q.answers.some((a) => used.has(a))) continue;
		out.push(q);
		for (const a of q.answers) used.add(a);
		if (out.length === size) break;
	}
	return out;
}

/** Is this control one of the honest answers? */
export const isRight = (prompt: FindPrompt, id: string | null | undefined): boolean =>
	!!id && prompt.answers.includes(id);

/** The honest answers' names, for "It is Cut" and "look at Cut or Auto". */
export function answerNames(panel: Panel, prompt: FindPrompt): string {
	const names = prompt.answers.map((a) => controlOf(panel, a)?.label ?? a);
	return names.length > 1 ? `${names.slice(0, -1).join(', ')} or ${names.at(-1)}` : names[0];
}

const lowerFirst = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

/**
 * The calm line for a pick that was not the one: what the picked control does instead (the
 * Explore words, so the two never disagree), then where to look. Never "wrong".
 */
export function missLine(panel: Panel, prompt: FindPrompt, picked: string): string {
	const c = controlOf(panel, picked);
	const back = `For this job, look at ${answerNames(panel, prompt)}.`;
	return c ? `That was ${c.label}: ${lowerFirst(c.words.what)} ${back}` : back;
}

/** One entry per prompt answered: true when the first pick was right. */
export function scoreFinds(found: readonly boolean[]) {
	const first = found.filter(Boolean).length;
	const score = found.length ? clampScore((first / found.length) * 100) : 0;
	return {
		first,
		of: found.length,
		score,
		clean: found.length > 0 && first === found.length,
		passed: passed(score)
	};
}
