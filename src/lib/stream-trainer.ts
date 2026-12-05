// The stream trainer's rules (docs/REFERENCE.md "Stream trainer"): pure and deterministic, no bindings, no
// clock of its own (callers pass `now`). A closed simulation: nothing here talks to the real
// stream, Subsplash, the sidecar or live Sunday mode.
import {
	CHECK_QUESTIONS,
	FAR_END,
	FAULTS,
	MOMENTS,
	ORDER_QUESTIONS,
	RESPONSES,
	sceneById,
	type Fault,
	type Moment,
	type ResponseId,
	type SceneId,
	type SetupId,
	type Step
} from '#lib/content/stream-trainer.js';
import { shuffled } from '#lib/practice/drills.js';

// ---------- going live: the pre-flight ----------

/** The next step still to do, or null when all are done. */
export const nextStep = (steps: readonly Step[], done: readonly string[]): Step | null =>
	steps.find((s) => !done.includes(s.key)) ?? null;

export type Tap = { ok: true; done: string[] } | { ok: false; line: string };

/**
 * A press on one pre-flight step. Only the next step in the order is taken; anything else gets a
 * calm word about what comes first, and nothing changes.
 */
export function tapStep(steps: readonly Step[], done: readonly string[], key: string): Tap {
	const step = steps.find((s) => s.key === key);
	if (!step) return { ok: false, line: 'That is not part of this check.' };
	if (done.includes(key)) return { ok: true, done: [...done] };
	const want = nextStep(steps, done)!;
	if (want.key === key) return { ok: true, done: [...done, key] };
	return { ok: false, line: `First: ${want.label.toLowerCase()}. ${want.why}` };
}

// ---------- the far end ----------

export type FarEnd = 'off' | 'arriving' | 'live' | 'ending' | 'ended';

/**
 * What a viewer at home sees, given when the computer started and stopped sending. The far end
 * runs `delayMs` behind the room both ways: it starts late and it also ends late.
 */
export function farEnd(at: {
	sentAt: number | null;
	stoppedAt: number | null;
	delayMs: number;
	now: number;
}): FarEnd {
	const { sentAt, stoppedAt, delayMs, now } = at;
	if (sentAt === null) return 'off';
	if (stoppedAt !== null) return now - stoppedAt >= delayMs ? 'ended' : 'ending';
	return now - sentAt >= delayMs ? 'live' : 'arriving';
}

/** A practice wait between the min and max, the same for the same seed. */
export function practiceDelay(seed: number): number {
	const span = FAR_END.practiceMaxMs - FAR_END.practiceMinMs;
	const pick = shuffled(
		Array.from({ length: 6 }, (_, i) => i),
		seed
	)[0];
	return FAR_END.practiceMinMs + Math.round((span * pick) / 5);
}

// ---------- watching it ----------

export const faultsFor = (setup: SetupId): Fault[] =>
	FAULTS.filter((f) => f.setups.includes(setup));

/** A short simulated service: `n` moments, never starting with the quiet "all is well" one. */
export function watchRound(setup: SetupId, seed: number, n = 4): Fault[] {
	const list = shuffled(faultsFor(setup), seed).slice(0, Math.min(n, faultsFor(setup).length));
	if (list[0]?.id === 'fine' && list.length > 1) [list[0], list[1]] = [list[1], list[0]];
	return list;
}

/** The responses a learner can pick from. The same five every time. */
export const responses = () => RESPONSES;

export interface Judged {
	right: boolean;
	/** What would happen after this pick (wrong picks only), then the calm explanation. */
	lines: string[];
}

export function judgeResponse(fault: Fault, pick: ResponseId): Judged {
	if (pick === fault.answer) return { right: true, lines: [fault.why] };
	const said = fault.ifNot?.[pick];
	const best = RESPONSES.find((r) => r.id === fault.answer)!.label;
	return {
		right: false,
		lines: [said ?? 'That would not fix this one.', `Better: ${best.toLowerCase()}. ${fault.why}`]
	};
}

// ---------- camera shots ----------

export type ShotMark = 'best' | 'fine' | 'not';

export function judgeShot(moment: Moment, scene: SceneId): ShotMark {
	if (scene === moment.fit) return 'best';
	return moment.alsoFine?.includes(scene) ? 'fine' : 'not';
}

export const shotMoments = (): readonly Moment[] => MOMENTS;

// ---------- check yourself ----------

export type CheckQuestion =
	| {
			kind: 'choice';
			id: string;
			prompt: string;
			options: string[];
			answer: number;
			why: string;
	  }
	| {
			kind: 'order';
			id: string;
			prompt: string;
			/** The right order. */
			steps: string[];
			/** The order it starts in, never already right. */
			start: string[];
			why: string;
	  };

export const CHECK_ROUND = 5;

/** A shot question from one moment: the fit and three scenes that do not fit it. */
export function shotQuestion(moment: Moment, seed: number): CheckQuestion {
	const fit = sceneById(moment.fit)!.name;
	const others = shuffled(
		['wide', 'pulpit', 'choir', 'font', 'slides', 'holding'].filter(
			(s) => s !== moment.fit && !moment.alsoFine?.includes(s as SceneId)
		),
		seed
	)
		.slice(0, 3)
		.map((s) => sceneById(s)!.name);
	const options = shuffled([fit, ...others], seed + 5);
	return {
		kind: 'choice',
		id: `shot-${moment.id}`,
		prompt: `${moment.what} Which shot?`,
		options,
		answer: options.indexOf(fit),
		why: moment.why
	};
}

/** Shuffles until the order is not already right (lists of two or more). */
export function startOrder(steps: readonly string[], seed: number): string[] {
	for (let i = 0; i < 8; i++) {
		const s = shuffled(steps, seed + i);
		if (s.some((x, j) => x !== steps[j])) return s;
	}
	return [...steps].reverse();
}

/**
 * Five questions: three choices (both set-ups), one order and one shot. The shot moment is one
 * whose fit no other scene shares, so it has one clear answer.
 */
export function checkRound(seed: number): CheckQuestion[] {
	const choices = shuffled(CHECK_QUESTIONS, seed)
		.slice(0, 3)
		.map((q) => ({
			kind: 'choice' as const,
			id: q.id,
			prompt: q.prompt,
			...reorder(q.options, q.answer, seed + q.id.length),
			why: q.why
		}));
	const o = shuffled(ORDER_QUESTIONS, seed + 1)[0];
	const order: CheckQuestion = {
		kind: 'order',
		id: o.id,
		prompt: o.prompt,
		steps: [...o.steps],
		start: startOrder(o.steps, seed + 2),
		why: o.why
	};
	const m = shuffled(MOMENTS, seed + 3)[0];
	const list = [...choices, order, shotQuestion(m, seed + 4)];
	return shuffled(list, seed + 6).slice(0, CHECK_ROUND);
}

function reorder(options: readonly string[], answer: number, seed: number) {
	const right = options[answer];
	const out = shuffled(options, seed);
	return { options: out, answer: out.indexOf(right) };
}

/** True when the order matches. */
export const orderRight = (steps: readonly string[], order: readonly string[]): boolean =>
	steps.length === order.length && steps.every((s, i) => order[i] === s);
