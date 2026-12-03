// Module 3, Pick up where you left off: the last unfinished lesson, final exam, drill or trainer
// (the loader checked it against the progress tables), then one or two offers for what to do
// next. Worded as offers, never "You haven't ...": no countdown, no expiry, no XP shown as a
// loss. Hidden during a live run (modulesFor) and when there is nothing to say. Pure.
//
// The marker itself is a `home_marks` row with key `resume`, whose value is a `ResumeRef`
// written by `formatResume` and read by `parseResume`. Both the Academy pages (to say where
// they are) and the server (to check it) use them.
import type { ModuleDef, NextOffer, ResumeItem } from './types.js';

export const TRAINER_REFS = ['desk', 'slides', 'stream'] as const;
export type TrainerRef = (typeof TRAINER_REFS)[number];

export type ResumeRef =
	| { kind: 'lesson'; course: string; lesson: string }
	| { kind: 'exam'; course: string }
	| { kind: 'drill'; drill: string }
	| { kind: 'trainer'; trainer: TrainerRef };

const SLUG = /^[a-z0-9][a-z0-9-]{0,60}$/i;
const ID = /^[a-z0-9][a-z0-9_-]{0,60}$/i;

/** `lesson:<course>/<lesson>`, `exam:<course>`, `drill:<id>` or `trainer:<id>`. */
export function formatResume(ref: ResumeRef): string {
	switch (ref.kind) {
		case 'lesson':
			return `lesson:${ref.course}/${ref.lesson}`;
		case 'exam':
			return `exam:${ref.course}`;
		case 'drill':
			return `drill:${ref.drill}`;
		case 'trainer':
			return `trainer:${ref.trainer}`;
	}
}

/** The mark's value back to a reference, or null for anything that is not one (never throws). */
export function parseResume(value: unknown): ResumeRef | null {
	if (typeof value !== 'string') return null;
	const i = value.indexOf(':');
	if (i < 0) return null;
	const kind = value.slice(0, i);
	const rest = value.slice(i + 1);
	if (kind === 'lesson') {
		const [course, lesson, extra] = rest.split('/');
		return course && lesson && extra === undefined && SLUG.test(course) && ID.test(lesson)
			? { kind, course, lesson }
			: null;
	}
	if (kind === 'exam') return SLUG.test(rest) ? { kind, course: rest } : null;
	if (kind === 'drill') return ID.test(rest) ? { kind, drill: rest } : null;
	if (kind === 'trainer')
		return (TRAINER_REFS as readonly string[]).includes(rest)
			? { kind, trainer: rest as TrainerRef }
			: null;
	return null;
}

/** The order offers come in: the path, then a course begun, then a drill, then an interest. */
export const NEXT_ORDER: readonly NextOffer['kind'][] = [
	'path',
	'lesson',
	'exam',
	'drill',
	'interest'
];
export const MAX_NEXTS = 2;

/**
 * One or two offers: in `NEXT_ORDER`, at most one of each kind, never the thing already
 * offered as Resume, and never a link twice.
 */
export function pickNexts(
	offers: readonly NextOffer[],
	resume: ResumeItem | null,
	max = MAX_NEXTS
): NextOffer[] {
	const seen = new Set<string>(resume ? [resume.href] : []);
	const out: NextOffer[] = [];
	for (const kind of NEXT_ORDER) {
		const o = offers.find((x) => x.kind === kind && !seen.has(x.href));
		if (!o) continue;
		seen.add(o.href);
		out.push(o);
		if (out.length >= max) break;
	}
	return out;
}

export const resume: ModuleDef = {
	id: 'resume',
	build({ data }) {
		if (data.live) return null;
		const nexts = pickNexts(data.nexts, data.resume);
		if (!data.resume && !nexts.length) return null;
		return { kind: 'resume', resume: data.resume, nexts };
	}
};
