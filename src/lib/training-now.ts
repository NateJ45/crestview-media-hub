// Who is learning what right now, for the top of Team training (docs/DESIGN.md "Team training"):
// first the people whose next step is a leader's sign-off, longest wait first, then everybody else on
// the way, longest on the same step first. Read from what the hub already holds (ticks, passed
// courses, the training marks) and pure, so the order and the words are tested without a database.
import type { TrainingJob } from './admin-info.js';
import { dayDate } from './team.js';
import { signedOff, type StepKind } from './training-paths.js';

/** One job's path with one person's marks on it (`jobPaths` in server/people-profile.ts). */
export interface PathNow {
	job: TrainingJob;
	label: string;
	tone: string;
	level: string;
	steps: {
		id: string;
		kind: StepKind;
		title: string;
		mark: { doneAt: string; sunday: string | null } | null;
	}[];
}

export interface LearnerNow {
	/** The rota name. */
	person: string;
	job: TrainingJob;
	label: string;
	tone: string;
	/** The step they are on. */
	step: string;
	title: string;
	/** Its place in the path, from 1. */
	at: number;
	done: number;
	total: number;
	/** yyyy-MM-dd of their last step; '' when the hub does not know (marked before it kept steps). */
	since: string;
	/** What their training mark says now: an Undo puts it back. */
	level: string;
	/** Their next step is one a leader signs off. */
	ready: boolean;
	/** The Sunday of the last step a leader signed off, '' for none: the next one is after it. */
	signed: string;
	/** The last day they were on this job (or there to learn) since then, '' for none. */
	been: string;
	/** The next day they are on it, '' for none. */
	coming: string;
}

/** Somebody on a day: the job they hold, or '' for the learning place, which names no job. */
export interface DayOn {
	date: string;
	person: string;
	job: string;
}

export const learnerKey = (l: Pick<LearnerNow, 'person' | 'job' | 'step'>) =>
	`${l.person}|${l.job}|${l.step}`;

const is = (level: string, word: string) => level.trim().toLowerCase() === word;

/**
 * One row per person and job that is under way: a step done, or marked as learning. Somebody is
 * ready when they have started and the next step is a leader's, the rule the queue uses
 * (`waitingForSignOff`). A trained job has nothing left to sign off and is never here.
 */
export function learnersNow(
	people: { person: string; paths: PathNow[] }[],
	days: DayOn[],
	today: string
): LearnerNow[] {
	const out: LearnerNow[] = [];
	for (const { person, paths } of people) {
		for (const p of paths) {
			if (is(p.level, 'trained')) continue;
			const done = p.steps.filter((s) => s.mark);
			const next = p.steps.find((s) => !s.mark);
			if (!next || (!done.length && !is(p.level, 'training'))) continue;
			const signed = done.reduce((d, s) => ((s.mark!.sunday ?? '') > d ? s.mark!.sunday! : d), '');
			const on = days
				.filter((d) => d.person === person && (d.job === p.job || d.job === ''))
				.map((d) => d.date)
				.sort();
			out.push({
				person,
				job: p.job,
				label: p.label,
				tone: p.tone,
				step: next.id,
				title: next.title,
				at: p.steps.indexOf(next) + 1,
				done: done.length,
				total: p.steps.length,
				since: done.reduce((d, s) => (s.mark!.doneAt > d ? s.mark!.doneAt : d), '').slice(0, 10),
				level: p.level.trim(),
				ready: done.length > 0 && signedOff(next.kind),
				signed,
				been: on.filter((d) => d <= today && d > signed).at(-1) ?? '',
				coming: on.find((d) => d > today) ?? ''
			});
		}
	}
	// Longest first. Nobody knows how long the undated ones have waited, so they come after. Among
	// the ready, those with a day on the job behind them come first: those can be signed off now.
	const age = (l: LearnerNow) => l.since || '9999';
	return out.sort(
		(a, b) =>
			Number(b.ready) - Number(a.ready) ||
			(a.ready ? Number(!!b.been) - Number(!!a.been) : 0) ||
			age(a).localeCompare(age(b)) ||
			a.person.localeCompare(b.person) ||
			a.label.localeCompare(b.label)
	);
}

const DAY = 86_400_000;

/** How long since that day, in calm words: "today", "3 days", "2 weeks", "4 months". '' when unknown. */
export function howLong(since: string, today: string): string {
	if (!since) return '';
	const days = Math.round((Date.parse(today) - Date.parse(since)) / DAY);
	if (!Number.isFinite(days) || days < 0) return '';
	if (days === 0) return 'today';
	const say = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
	if (days < 14) return say(days, 'day');
	if (days < 61) return say(Math.floor(days / 7), 'week');
	return say(Math.floor(days / 30.4), 'month');
}

/** The line under a name that is ready: "Waiting 2 weeks", "Ready today". */
export const readyWords = (l: Pick<LearnerNow, 'since'>, today: string): string => {
	const t = howLong(l.since, today);
	return t === 'today' ? 'Ready today' : t ? `Waiting ${t}` : '';
};

/**
 * What the hub knows about their day on the job: "On Camera Sun, Dec 27", "Next on Camera Sun, Jan
 * 10", or "Needs a day on Camera first", which is the leader's to give.
 */
export const sundayWords = (l: Pick<LearnerNow, 'label' | 'been' | 'coming'>): string =>
	l.been
		? `On ${l.label} ${dayDate(l.been)}`
		: l.coming
			? `Next on ${l.label} ${dayDate(l.coming)}`
			: `Needs a day on ${l.label} first`;

/** How long they have been on a step of their own: "3 weeks on this step", "New on this step". */
export const onStepWords = (l: Pick<LearnerNow, 'since'>, today: string): string => {
	const t = howLong(l.since, today);
	return t === 'today' ? 'New on this step' : t ? `${t} on this step` : '';
};

/** The board opens on the job with most people ready, then most learning; camera when nobody is. */
export function busiestJob(learners: LearnerNow[], jobs: readonly string[]): string {
	const score = (j: string) =>
		learners.reduce((n, l) => (l.job === j ? n + (l.ready ? 100 : 1) : n), 0);
	return [...jobs].sort((a, b) => score(b) - score(a))[0] ?? 'camera';
}
