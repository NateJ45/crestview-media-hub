// Panic cards ("Something's wrong"): the shape, the checks, the drafts that ship with the hub
// and the order they are shown in. Pure, no bindings. A card is a `documents` row of kind
// 'panic' (#lib/server/panic-cards.js); until a coordinator saves one, the draft below is what
// people see, marked "Draft to check". The drafts are generic on purpose: no names of the
// church's equipment, no network details, roles rather than people.
import { GEAR_JOBS, type GearJob, type GearState } from './gear.js';

export const PANIC_KIND = 'panic';
export const PANIC_LIMITS = {
	title: 80,
	tries: 5,
	step: 110,
	grab: 60,
	fallback: 220,
	gear: 6,
	docs: 3
};

export interface PanicTry {
	text: string;
	/** A wiki slug, '' for none. */
	guide: string;
}

export interface PanicContent {
	/** The symptom, as the operator would say it. */
	title: string;
	job: GearJob | '';
	tries: PanicTry[];
	/** A role, never a name. */
	grab: string;
	/** Gear ids. */
	gear: string[];
	fallback: string;
	/** Library document ids (docs/REFERENCE.md "Document library"). */
	docs?: string[];
}

export interface PanicDraft extends PanicContent {
	slug: string;
}

/** One card as the operator sees it, with guides and gear looked up. */
export interface PanicCardView {
	slug: string;
	title: string;
	job: GearJob | '';
	/** True while no coordinator has saved the card. */
	draft: boolean;
	tries: { text: string; guide: { slug: string; title: string } | null }[];
	grab: string;
	/** `map` is a link to the booth map with the path through this item lit, when it is on one. */
	gear: { id: string; name: string; room: string; state: GearState; map?: string }[];
	fallback: string;
	/** Linked documents the whole team may open. */
	docs?: { id: string; title: string; old: boolean }[];
}

/** What `PanicCards` draws. */
export interface PanicDeck {
	/** The viewer's own jobs; their cards come first. */
	jobs: GearJob[];
	cards: PanicCardView[];
}

/** What `PanicCards` sends when an operator says how it went. */
export interface PanicOutcome {
	card: string;
	/** The last step tried, 1 to 5, or null when none was ticked. */
	step: number | null;
	fixed: boolean;
	/** Only asked when still broken. */
	stopping: boolean;
}

const plain = (text: string): PanicTry => ({ text, guide: '' });

export const PANIC_DRAFTS: readonly PanicDraft[] = [
	{
		slug: 'no-sound-room',
		title: 'No sound in the room',
		job: 'sound',
		tries: [
			plain('Check nothing is muted: the channel, any groups and the main output.'),
			plain('Check the main fader is up to its usual mark.'),
			plain('Look for a signal light or meter moving when someone speaks.'),
			plain('Check the speakers and amplifiers have their power lights on.'),
			plain('Load the usual Sunday scene again, if your desk has one.')
		],
		grab: 'The sound operator or the leader on duty',
		gear: [],
		fallback: 'Ask the speaker to project without a microphone and tell a leader after.'
	},
	{
		slug: 'mic-silent',
		title: 'A microphone is silent',
		job: 'sound',
		tries: [
			plain('Is the microphone switched on, and its own mute off?'),
			plain('Swap in a fresh battery.'),
			plain('Check you are on the right channel and it is not muted.'),
			plain('Hand them the spare microphone and unmute its channel.')
		],
		grab: 'The sound operator or the leader on duty',
		gear: [],
		fallback: 'Hand over any working microphone and carry on. Sort the broken one after.'
	},
	{
		slug: 'feedback',
		title: 'Squealing or ringing (feedback)',
		job: 'sound',
		tries: [
			plain('Pull the main fader down a little, straight away.'),
			plain('Find the open microphone near a speaker and mute it.'),
			plain('Mute any microphone nobody is using.'),
			plain('Bring the level back up slowly.')
		],
		grab: 'The sound operator',
		gear: [],
		fallback: 'Keep the level lower for the rest of the service.'
	},
	{
		slug: 'no-sound-stream',
		title: 'No sound on the stream',
		job: 'stream',
		tries: [
			plain('Play the live stream on a phone with headphones to make sure it is really silent.'),
			plain('Check the stream software shows its audio meter moving and is not muted.'),
			plain('Check the audio feed from the sound desk to the stream is turned up.'),
			plain('Push the audio cable in firmly at both ends.'),
			plain('Restart the audio input in the stream software.')
		],
		grab: 'The sound operator, then the leader on duty',
		gear: [],
		fallback: 'Carry on with the stream as it is and tell a leader after.'
	},
	{
		slug: 'stream-stopped',
		title: 'The stream has stopped or will not start',
		job: 'stream',
		tries: [
			plain('Check the computer still has an internet connection.'),
			plain('Look for an error message in the stream software.'),
			plain('Stop the stream, wait ten seconds, then start it again.'),
			plain('Check the event on the streaming page is still the one for today.'),
			plain('Close and reopen the stream software, then start again.')
		],
		grab: 'The leader on duty',
		gear: [],
		fallback: 'Carry on without the stream, keep recording if you can, and tell a leader after.'
	},
	{
		slug: 'slides-frozen',
		title: 'Slides are frozen',
		job: 'pp',
		tries: [
			plain('Click the next slide once with the mouse, then wait a few seconds.'),
			plain('Check the keyboard and mouse still work.'),
			plain('Clear the screen to blank, then click the slide again.'),
			plain('Quit the slides program and open it again.'),
			plain('Restart the computer. Tell the person leading first.')
		],
		grab: 'The leader on duty',
		gear: [],
		fallback: 'Leave the screens blank and let the service carry on from the printed order.'
	},
	{
		slug: 'screens-blank',
		title: 'Nothing on the screens',
		job: 'pp',
		tries: [
			plain('Check the screens or projectors are switched on and not sleeping.'),
			plain('Check the slides program is sending to the screens and has not been cleared.'),
			plain('Push the video cables in firmly.'),
			plain('Check each screen is on the right input.')
		],
		grab: 'The leader on duty',
		gear: [],
		fallback: 'Carry on without the screens. Someone at the front can read the words aloud.'
	},
	{
		slug: 'camera-black',
		title: 'Camera is black',
		job: 'cam',
		tries: [
			plain('Take off the lens cap and check the camera is switched on.'),
			plain('Check it has power or a charged battery.'),
			plain('Check you have the right camera selected on the switcher.'),
			plain('Push the video cable in firmly at both ends.'),
			plain('Turn the camera off, wait ten seconds and turn it on again.')
		],
		grab: 'The camera operator or the leader on duty',
		gear: [],
		fallback: 'Switch to another camera or a still picture and keep going.'
	},
	{
		slug: 'camera-picture',
		title: 'Picture is blurry, dark or the wrong colour',
		job: 'cam',
		tries: [
			plain('Zoom all the way in, focus, then zoom back out.'),
			plain('Open the iris or raise the exposure a little at a time.'),
			plain('Check white balance is set the usual way.'),
			plain('Compare with another camera before changing anything else.')
		],
		grab: 'The camera operator',
		gear: [],
		fallback: 'Use the best-looking shot and leave the settings alone until after.'
	},
	{
		slug: 'computer-stuck',
		title: 'A computer is stuck or very slow',
		job: '',
		tries: [
			plain('Wait thirty seconds before clicking again.'),
			plain('Close anything you do not need for the service.'),
			plain('Quit the program that is stuck and open it again.'),
			plain('Restart the computer. Tell the person leading first.')
		],
		grab: 'The leader on duty',
		gear: [],
		fallback: 'Carry on without that computer and tell a leader after.'
	}
];

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const GUIDE_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*(?:\/[a-z0-9]+(?:-[a-z0-9]+)*)*$/;

/** A permanent slug from the symptom's words. */
export function panicSlug(title: string): string {
	return title
		.toLowerCase()
		.replace(/['’]/g, '')
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-+|-+$/g, '')
		.slice(0, 60)
		.replace(/-+$/g, '');
}

export const isPanicSlug = (s: string) => s.length > 0 && s.length <= 60 && SLUG_RE.test(s);

const line = (s: unknown) => (typeof s === 'string' ? s.replace(/\s+/g, ' ').trim() : '');

export type PanicProblems = Partial<
	Record<'title' | 'job' | 'tries' | 'grab' | 'gear' | 'fallback' | 'docs', string>
>;

/** Checks what the editor sent; empty step lines are dropped. */
export function cleanPanic(
	input: PanicContent
): { ok: true; value: PanicContent } | { ok: false; problems: PanicProblems } {
	const problems: PanicProblems = {};
	const title = line(input.title);
	const grab = line(input.grab);
	const fallback = line(input.fallback);
	const tries = input.tries
		.map((t) => ({ text: line(t.text), guide: line(t.guide) }))
		.filter((t) => t.text);
	const gear = [...new Set(input.gear.filter(Boolean))];

	if (!title) problems.title = 'Say what is wrong, as the operator would say it.';
	else if (title.length > PANIC_LIMITS.title) problems.title = 'Use fewer words.';
	if (input.job && !GEAR_JOBS.includes(input.job)) problems.job = 'Pick a job.';
	if (!tries.length) problems.tries = 'Add at least one thing to try.';
	else if (tries.length > PANIC_LIMITS.tries) problems.tries = 'Five things at most.';
	else if (tries.some((t) => t.text.length > PANIC_LIMITS.step))
		problems.tries = 'Keep each step to one short line.';
	else if (tries.some((t) => t.guide && !GUIDE_RE.test(t.guide)))
		problems.tries = 'One of the guide links is not right.';
	if (!grab) problems.grab = 'Say who to grab, as a role.';
	else if (grab.length > PANIC_LIMITS.grab) problems.grab = 'Use fewer words.';
	if (gear.length > PANIC_LIMITS.gear) problems.gear = `Pick up to ${PANIC_LIMITS.gear}.`;
	if (!fallback) problems.fallback = 'Say the safe thing to do if nothing works.';
	else if (fallback.length > PANIC_LIMITS.fallback) problems.fallback = 'Keep it to a sentence.';

	const docs = [...new Set((input.docs ?? []).filter((d) => /^[a-z0-9]{12}$/.test(d)))];
	if (docs.length > PANIC_LIMITS.docs) problems.docs = `Pick up to ${PANIC_LIMITS.docs}.`;

	if (Object.keys(problems).length) return { ok: false, problems };
	// Left off when there are none, so cards saved before the library stay the same.
	const value = { title, job: input.job, tries, grab, gear, fallback };
	return { ok: true, value: docs.length ? { ...value, docs } : value };
}

/** A stored document's title and meta back into content; null when it does not hold a card. */
export function panicFromDoc(title: string, meta: Record<string, unknown>): PanicContent | null {
	const rawTries = Array.isArray(meta.tries) ? meta.tries : [];
	const r = cleanPanic({
		title,
		job: (typeof meta.job === 'string' ? meta.job : '') as GearJob | '',
		tries: rawTries.map((t) => {
			const o = (t ?? {}) as Record<string, unknown>;
			return { text: line(o.text), guide: line(o.guide) };
		}),
		grab: line(meta.grab),
		gear: Array.isArray(meta.gear)
			? meta.gear.filter((g): g is string => typeof g === 'string')
			: [],
		fallback: line(meta.fallback),
		docs: Array.isArray(meta.docs)
			? meta.docs.filter((d): d is string => typeof d === 'string')
			: []
	});
	return r.ok ? r.value : null;
}

/** Your own job's cards first, then the ones for any job, then the rest. */
export function sortForJobs<T extends { job: GearJob | '' }>(cards: readonly T[], jobs: GearJob[]) {
	const rank = (c: T) => (c.job && jobs.includes(c.job) ? 0 : c.job === '' ? 1 : 2);
	return cards
		.map((c, i) => ({ c, i }))
		.sort((a, b) => rank(a.c) - rank(b.c) || a.i - b.i)
		.map((x) => x.c);
}

/** The words stored on a fault that came from a card. */
export function outcomeWords(title: string, o: Pick<PanicOutcome, 'fixed' | 'step'>): string {
	const at = o.step ? ` at step ${o.step}` : '';
	return o.fixed
		? `${title}. Fixed with the help card${at}.`
		: `${title}. Still broken after the help card${at}.`;
}
