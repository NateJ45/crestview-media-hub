// The game layer's maths (docs/DESIGN.md "Game layer"). XP is DERIVED, never stored: this turns
// what a person has already done (path steps, lessons, quizzes, courses, the Training tab,
// Sundays served) into events with points. Everyone gets credit for past work on day one, and
// nothing can drift: undo a step and it simply stops counting. There is no "lost XP" anywhere
// and a failed quiz earns nothing and is never shown as a loss. Pure, so it is tested alone
// (xp.spec.ts). Only a person's OWN numbers are ever built from this; there is no ranking.
import { liveJobNames } from '#lib/job-names.js';
import type { TrainingJob } from './admin-info.js';
import { selfTicked, type StepKind } from './training-paths.js';
import { reasonInfo } from './thanks.js';

/** Practice drills: a one-off amount per drill passed, and a small capped amount each week. */
export const PRACTICE_XP = { firstPass: 15, perRound: 5, roundsPerWeek: 3 } as const;
/**
 * A guide read to the end (docs/REFERENCE.md "Reading progress"). The percent comes from the browser, so
 * it is small and only the first few of a day count.
 */
export const READING_XP = { perGuide: 5, guidesPerDay: 5 } as const;

// ---------- sources ----------

export type XpSource =
	| 'step-self'
	| 'step-signed'
	| 'lesson'
	| 'quiz'
	| 'quiz-first'
	| 'course'
	| 'path'
	| 'training'
	| 'trained'
	| 'sunday'
	| 'shoot'
	| 'drill'
	| 'practice'
	| 'guide'
	| 'thanks';

/** Where the points come from. `icon` and `hue` (a `--game-*` token) give each its look. */
export const XP_SOURCES: Record<
	XpSource,
	{ label: string; points: number; icon: string; hue: GameHue; how: string }
> = {
	'step-self': {
		label: 'Read or watch',
		points: 10,
		icon: 'book',
		hue: 'sky',
		how: 'A guide or video step you tick'
	},
	'step-signed': {
		label: 'Signed off on a Sunday',
		points: 40,
		icon: 'clipboard',
		hue: 'iris',
		how: 'Shadow 30, beside you 40, on your own 60'
	},
	lesson: { label: 'Lesson', points: 5, icon: 'play', hue: 'sky', how: 'Each lesson you tick' },
	quiz: {
		label: 'Exam passed',
		points: 30,
		icon: 'check',
		hue: 'orchid',
		how: 'Passing a final exam'
	},
	'quiz-first': {
		label: 'First-try pass',
		points: 20,
		icon: 'target',
		hue: 'orchid',
		how: 'Passing on your first go'
	},
	course: {
		label: 'Course finished',
		points: 40,
		icon: 'layers',
		hue: 'orchid',
		how: 'Every lesson done and the final exam passed'
	},
	path: {
		label: 'Path finished',
		points: 100,
		icon: 'flag',
		hue: 'gold',
		how: 'Every step of a job path'
	},
	training: {
		label: 'Reached Training',
		points: 50,
		icon: 'route',
		hue: 'bronze',
		how: 'A job moves to Training'
	},
	trained: {
		label: 'Trained on a job',
		points: 150,
		icon: 'medal',
		hue: 'gold',
		how: 'A job moves to Trained'
	},
	sunday: {
		label: 'Sunday served',
		points: 20,
		icon: 'calendar',
		hue: 'slate',
		how: 'Each Sunday you were on the schedule'
	},
	shoot: {
		label: 'Shoot uploaded',
		points: 30,
		icon: 'camera',
		hue: 'bronze',
		how: 'Each shoot you covered and uploaded'
	},
	drill: {
		label: 'Drill passed',
		points: PRACTICE_XP.firstPass,
		icon: 'target',
		hue: 'bronze',
		how: 'Once for each practice drill'
	},
	practice: {
		label: 'Practice',
		points: PRACTICE_XP.perRound,
		icon: 'play',
		hue: 'sky',
		how: 'Up to 3 rounds a week count'
	},
	guide: {
		label: 'Guide read',
		points: READING_XP.perGuide,
		icon: 'book',
		hue: 'sky',
		how: 'Each guide read to the end, up to 5 a day'
	},
	thanks: {
		label: 'Thanked',
		points: 10,
		icon: 'medal',
		hue: 'orchid',
		how: '10 to 20, from a leader'
	}
};

export const XP_SOURCE_ORDER: readonly XpSource[] = [
	'sunday',
	'shoot',
	'trained',
	'training',
	'path',
	'course',
	'quiz-first',
	'quiz',
	'step-signed',
	'step-self',
	'lesson',
	'thanks',
	'drill',
	'practice',
	'guide'
];

/** The `--game-*` colour tokens in src/app.css (both themes). */
export type GameHue = 'slate' | 'bronze' | 'sky' | 'iris' | 'orchid' | 'gold';

/** Points for one path step: more for a coordinator's sign-off than for a tick. */
export function stepPoints(kind: StepKind): number {
	if (kind === 'course') return 0; // the course pays (quiz pass), never twice
	if (selfTicked(kind)) return XP_SOURCES['step-self'].points;
	return kind === 'shadow' ? 30 : kind === 'beside' ? 40 : 60;
}

// ---------- facts in ----------

export interface XpFacts {
	/** Path steps counted as done (course steps included: they ride on the quiz). */
	steps: { job: TrainingJob; stepId: string; kind: StepKind; at: string }[];
	/** Each job path: steps in it and steps done, and when the last one was done. */
	paths: { job: TrainingJob; total: number; done: number; lastAt: string }[];
	lessons: { course: string; lessonId: string; at: string }[];
	courses: {
		slug: string;
		job: TrainingJob | null;
		lessonsTotal: number;
		lessonsDone: number;
		attempts: { score: number; passed: boolean; at: string }[];
	}[];
	/** The Training tab (or, for Photo and Video, the path) per job: '' | 'Training' | 'Trained'. */
	training: Partial<Record<TrainingJob, string>>;
	/** Distinct service days served (YYYY-MM-DD), past ones only. */
	sundays: string[];
	/** Shoots the person covered and said they uploaded (live claims only). */
	shoots: { id: string; at: string }[];
	/** Practice drills played; `firstPassAt` and `cleanAt` are set once ('' until then). */
	drills: { drill: string; firstPassAt: string; cleanAt: string }[];
	/** Rounds finished per week (the Monday), for the capped weekly amount. */
	practiceWeeks: { week: string; rounds: number }[];
	/** Coordinator thanks that have not been archived. */
	thanks: { id: string; reason: string; at: string }[];
	/** Guides read to the end (course lessons left out), oldest first. */
	guidesRead: { pageId: string; at: string }[];
}

export const emptyFacts = (): XpFacts => ({
	steps: [],
	paths: [],
	lessons: [],
	courses: [],
	training: {},
	sundays: [],
	shoots: [],
	drills: [],
	practiceWeeks: [],
	thanks: [],
	guidesRead: []
});

/**
 * Photo and Video are not on the Sheet's Training tab, so a finished path is what "Trained"
 * means for them. The booth jobs follow the tab and nothing else.
 */
export function trainedLevel(job: TrainingJob, tab: string, pathDone: boolean): string {
	if (tab === 'Trained' || tab === 'Training') return tab;
	if ((job === 'photo' || job === 'video') && pathDone) return 'Trained';
	return '';
}

// ---------- events out ----------

export interface XpEvent {
	key: string;
	source: XpSource;
	points: number;
	/** ISO date or time it happened, or '' when the record carries no date. */
	at: string;
	label: string;
	job?: TrainingJob;
}

const JOB_WORD: Record<TrainingJob, string> = liveJobNames({
	camera: 'Camera',
	sound: 'Sound',
	pro: 'ProPresenter',
	stream: 'Stream',
	photo: 'Photo',
	video: 'Video'
});

/** The first passing attempt, and whether it was also the first attempt. */
export function passInfo(attempts: { passed: boolean; at: string }[]) {
	const sorted = [...attempts].sort((a, b) => a.at.localeCompare(b.at));
	const first = sorted.find((a) => a.passed);
	return { first: first ?? null, firstTry: !!first && sorted[0] === first };
}

export function xpEvents(f: XpFacts): XpEvent[] {
	const out: XpEvent[] = [];
	for (const s of f.steps) {
		const points = stepPoints(s.kind);
		if (!points) continue;
		out.push({
			key: `step:${s.job}:${s.stepId}`,
			source: selfTicked(s.kind) ? 'step-self' : 'step-signed',
			points,
			at: s.at,
			label: `${JOB_WORD[s.job]} path step`,
			job: s.job
		});
	}
	for (const l of f.lessons) {
		out.push({
			key: `lesson:${l.course}:${l.lessonId}`,
			source: 'lesson',
			points: XP_SOURCES.lesson.points,
			at: l.at,
			label: 'Lesson done'
		});
	}
	for (const c of f.courses) {
		const { first, firstTry } = passInfo(c.attempts);
		if (!first) continue;
		out.push({
			key: `quiz:${c.slug}`,
			source: 'quiz',
			points: XP_SOURCES.quiz.points,
			at: first.at,
			label: 'Exam passed'
		});
		if (firstTry) {
			out.push({
				key: `quiz-first:${c.slug}`,
				source: 'quiz-first',
				points: XP_SOURCES['quiz-first'].points,
				at: first.at,
				label: 'Passed on the first try'
			});
		}
		if (c.lessonsTotal > 0 && c.lessonsDone >= c.lessonsTotal) {
			out.push({
				key: `course:${c.slug}`,
				source: 'course',
				points: XP_SOURCES.course.points,
				at: first.at,
				label: 'Course finished'
			});
		}
	}
	for (const p of f.paths) {
		if (p.total > 0 && p.done >= p.total) {
			out.push({
				key: `path:${p.job}`,
				source: 'path',
				points: XP_SOURCES.path.points,
				at: p.lastAt,
				label: `${JOB_WORD[p.job]} path finished`,
				job: p.job
			});
		}
	}
	for (const [job, level] of Object.entries(f.training) as [TrainingJob, string][]) {
		if (level !== 'Training' && level !== 'Trained') continue;
		const at = f.steps
			.filter((s) => s.job === job && !selfTicked(s.kind) && s.kind !== 'course')
			.map((s) => s.at)
			.sort()
			.at(-1);
		out.push({
			key: `training:${job}`,
			source: 'training',
			points: XP_SOURCES.training.points,
			at: at ?? '',
			label: `${JOB_WORD[job]}: Training`,
			job
		});
		if (level === 'Trained') {
			out.push({
				key: `trained:${job}`,
				source: 'trained',
				points: XP_SOURCES.trained.points,
				at: at ?? '',
				label: `${JOB_WORD[job]}: Trained`,
				job
			});
		}
	}
	for (const d of new Set(f.sundays)) {
		out.push({
			key: `sunday:${d}`,
			source: 'sunday',
			points: XP_SOURCES.sunday.points,
			at: d,
			label: 'Sunday served'
		});
	}
	for (const d of f.drills) {
		if (!d.firstPassAt) continue;
		out.push({
			key: `drill:${d.drill}`,
			source: 'drill',
			points: PRACTICE_XP.firstPass,
			at: d.firstPassAt,
			label: 'Drill passed'
		});
	}
	for (const w of f.practiceWeeks) {
		const rounds = Math.min(Math.max(0, w.rounds), PRACTICE_XP.roundsPerWeek);
		if (!rounds) continue;
		out.push({
			key: `practice:${w.week}`,
			source: 'practice',
			points: rounds * PRACTICE_XP.perRound,
			at: w.week,
			label: 'Practice'
		});
	}
	// Guides read: each pays once, and only the first few of a day (oldest first) count.
	const perDay = new Map<string, number>();
	for (const g of [...f.guidesRead].sort((a, b) => a.at.localeCompare(b.at))) {
		const day = g.at.slice(0, 10);
		const n = perDay.get(day) ?? 0;
		if (n >= READING_XP.guidesPerDay) continue;
		perDay.set(day, n + 1);
		out.push({
			key: `guide:${g.pageId}`,
			source: 'guide',
			points: READING_XP.perGuide,
			at: g.at,
			label: 'Guide read'
		});
	}
	for (const sh of f.shoots) {
		out.push({
			key: `shoot:${sh.id}`,
			source: 'shoot',
			points: XP_SOURCES.shoot.points,
			at: sh.at,
			label: 'Shoot uploaded'
		});
	}
	for (const t of f.thanks) {
		out.push({
			key: `thanks:${t.id}`,
			source: 'thanks',
			points: reasonInfo(t.reason).xp,
			at: t.at,
			label: `Thanks: ${reasonInfo(t.reason).label}`
		});
	}
	return out;
}

export interface XpTotals {
	total: number;
	bySource: Record<XpSource, { points: number; count: number }>;
}

export function xpTotals(events: readonly XpEvent[]): XpTotals {
	const bySource = Object.fromEntries(
		(Object.keys(XP_SOURCES) as XpSource[]).map((s) => [s, { points: 0, count: 0 }])
	) as XpTotals['bySource'];
	let total = 0;
	for (const e of events) {
		total += e.points;
		bySource[e.source].points += e.points;
		bySource[e.source].count += 1;
	}
	return { total, bySource };
}

// ---------- levels ----------

export interface LevelDef {
	level: number;
	title: string;
	/** XP needed to reach it. */
	at: number;
	hue: GameHue;
	/** The emblem shape, one per band of two levels. */
	shape: 'disc' | 'square' | 'hex' | 'octagon' | 'crest';
	/** One line of encouragement under the title. */
	blurb: string;
}

/**
 * Team titles that fit every team (AV, Creative, worship), not one desk: the early levels come
 * quickly, the later ones take a year.
 */
export const LEVELS: readonly LevelDef[] = [
	{
		level: 1,
		title: 'Newcomer',
		at: 0,
		hue: 'slate',
		shape: 'disc',
		blurb: 'Welcome to the team.'
	},
	{ level: 2, title: 'Learner', at: 50, hue: 'slate', shape: 'disc', blurb: 'Finding your feet.' },
	{ level: 3, title: 'Crew', at: 150, hue: 'sky', shape: 'square', blurb: 'Part of the Sunday.' },
	{
		level: 4,
		title: 'Regular',
		at: 300,
		hue: 'sky',
		shape: 'square',
		blurb: 'Steady week to week.'
	},
	{ level: 5, title: 'Mainstay', at: 500, hue: 'iris', shape: 'hex', blurb: 'The one others ask.' },
	{ level: 6, title: 'Mentor', at: 800, hue: 'iris', shape: 'hex', blurb: 'Bringing others on.' },
	{
		level: 7,
		title: 'Specialist',
		at: 1200,
		hue: 'orchid',
		shape: 'octagon',
		blurb: 'Knows it inside out.'
	},
	{
		level: 8,
		title: 'Lead',
		at: 1800,
		hue: 'orchid',
		shape: 'octagon',
		blurb: 'Holding the room.'
	},
	{
		level: 9,
		title: 'Anchor',
		at: 2600,
		hue: 'gold',
		shape: 'crest',
		blurb: 'Keeps it all steady.'
	},
	{ level: 10, title: 'Pillar', at: 3600, hue: 'gold', shape: 'crest', blurb: 'The whole picture.' }
];

export const MAX_LEVEL = LEVELS[LEVELS.length - 1].level;

export interface LevelInfo {
	def: LevelDef;
	next: LevelDef | null;
	xp: number;
	/** XP into this level and the span to the next (0 span at the top). */
	into: number;
	span: number;
	toNext: number;
	/** 0 to 1 across this level; 1 at the top. */
	fraction: number;
}

export function levelFor(xp: number): LevelInfo {
	const n = Math.max(0, Math.floor(xp));
	let i = 0;
	while (i + 1 < LEVELS.length && n >= LEVELS[i + 1].at) i++;
	const def = LEVELS[i];
	const next = LEVELS[i + 1] ?? null;
	const into = n - def.at;
	const span = next ? next.at - def.at : 0;
	return {
		def,
		next,
		xp: n,
		into,
		span,
		toNext: next ? next.at - n : 0,
		fraction: next ? into / span : 1
	};
}

export const levelDef = (level: number): LevelDef =>
	LEVELS[Math.min(Math.max(level, 1), MAX_LEVEL) - 1];

// ---------- history ----------

export interface XpPoint {
	/** yyyy-MM */
	month: string;
	label: string;
	/** XP earned in the month. */
	gained: number;
	/** Running total at the end of the month. */
	total: number;
}

const monthLabel = (ym: string) =>
	new Date(`${ym}-01T12:00:00Z`).toLocaleDateString('en-US', {
		month: 'short',
		timeZone: 'UTC'
	});

/**
 * XP by month for the last `months` months ending at `today`, with a running total. Events with
 * no date, and anything older than the window, sit in the starting total. Only ever rises.
 */
export function xpHistory(events: readonly XpEvent[], today: string, months = 6): XpPoint[] {
	const [ty, tm] = today.split('-').map(Number);
	const keys: string[] = [];
	for (let i = months - 1; i >= 0; i--) {
		const d = new Date(Date.UTC(ty, tm - 1 - i, 1));
		keys.push(`${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`);
	}
	const first = keys[0];
	let base = 0;
	const gained = new Map<string, number>(keys.map((k) => [k, 0]));
	for (const e of events) {
		const m = e.at.slice(0, 7);
		if (!/^\d{4}-\d{2}$/.test(m) || m < first) base += e.points;
		else if (gained.has(m)) gained.set(m, gained.get(m)! + e.points);
		// A date after today (a data slip) is not counted into a month we do not show.
		else base += 0;
	}
	let run = base;
	return keys.map((k) => {
		run += gained.get(k)!;
		return { month: k, label: monthLabel(k), gained: gained.get(k)!, total: run };
	});
}

// ---------- quests ----------

export type QuestType = 'step' | 'signoff' | 'lesson' | 'quiz' | 'course';

export const QUEST_INFO: Record<QuestType, { label: string; icon: string; hue: GameHue }> = {
	step: { label: 'Path step', icon: 'route', hue: 'sky' },
	signoff: { label: 'Sunday step', icon: 'clipboard', hue: 'iris' },
	lesson: { label: 'Lesson', icon: 'play', hue: 'sky' },
	quiz: { label: 'Exam', icon: 'check', hue: 'orchid' },
	course: { label: 'Course', icon: 'layers', hue: 'orchid' }
};

export interface Quest {
	id: string;
	type: QuestType;
	title: string;
	where: string;
	xp: number;
	href: string;
}

export interface QuestInput {
	paths: {
		job: TrainingJob;
		label: string;
		level: string;
		next: { id: string; title: string; kind: StepKind } | null;
	}[];
	courses: {
		slug: string;
		title: string;
		state: 'not-started' | 'started' | 'lessons-done' | 'passed';
		nextLessonId: string | null;
		nextLessonTitle: string;
		attempts: number;
	}[];
}

/** Up to three concrete next things, each with the XP it gives and a link straight to it. */
export function nextQuests(input: QuestInput, max = 3): Quest[] {
	const picks: Quest[] = [];
	// The course on the go first: its next lesson, or its quiz.
	for (const c of input.courses) {
		if (c.state === 'started' && c.nextLessonId) {
			picks.push({
				id: `lesson:${c.slug}`,
				type: 'lesson',
				title: c.nextLessonTitle || 'Next lesson',
				where: c.title,
				xp: XP_SOURCES.lesson.points,
				href: `/my/learn/c/${c.slug}/${c.nextLessonId}`
			});
		}
	}
	for (const c of input.courses) {
		if (c.state === 'lessons-done' || (c.state === 'started' && !c.nextLessonId)) {
			const retake = c.attempts > 0;
			picks.push({
				id: `quiz:${c.slug}`,
				type: 'quiz',
				title: retake ? `Try the exam again: ${c.title}` : `Take the exam: ${c.title}`,
				where: c.title,
				xp: XP_SOURCES.quiz.points + (retake ? 0 : XP_SOURCES['quiz-first'].points),
				href: `/my/learn/c/${c.slug}/quiz`
			});
		}
	}
	// Path steps: jobs being learned first, then others begun.
	const order = [...input.paths].sort(
		(a, b) => Number(b.level === 'Training') - Number(a.level === 'Training')
	);
	for (const p of order) {
		if (!p.next || p.level === 'Trained') continue;
		const signed = !selfTicked(p.next.kind) && p.next.kind !== 'course';
		picks.push({
			id: `step:${p.job}:${p.next.id}`,
			type: signed ? 'signoff' : 'step',
			title: p.next.title,
			where: `${p.label} path`,
			xp: stepPoints(p.next.kind),
			href: `/my/learn/paths?job=${p.job}`
		});
	}
	// Something to start, when nothing is on the go.
	for (const c of input.courses) {
		if (c.state === 'not-started' && c.nextLessonId) {
			picks.push({
				id: `course:${c.slug}`,
				type: 'course',
				title: `Start ${c.title}`,
				where: 'Course',
				xp: XP_SOURCES.lesson.points,
				href: `/my/learn/c/${c.slug}`
			});
		}
	}
	// Mix the types before repeating one.
	const out: Quest[] = [];
	const seen = new Set<QuestType>();
	for (const q of picks) {
		if (out.length < max && !seen.has(q.type)) {
			out.push(q);
			seen.add(q.type);
		}
	}
	for (const q of picks) if (out.length < max && !out.includes(q)) out.push(q);
	return out.slice(0, max);
}

/**
 * The XP a quiz submit earns, worked out BEFORE the attempt is stored: only a first pass pays
 * (a pass, plus a first-try bonus if it was the first attempt, plus the course bonus when
 * every lesson is also done). A fail, or a pass of a quiz already passed, earns nothing and is
 * never shown as a loss.
 */
export function quizPassPoints(p: {
	attempts: number;
	passedBefore: boolean;
	lessonsDone: number;
	lessonsTotal: number;
}): number {
	if (p.passedBefore) return 0;
	let n = XP_SOURCES.quiz.points;
	if (p.attempts === 0) n += XP_SOURCES['quiz-first'].points;
	if (p.lessonsTotal > 0 && p.lessonsDone >= p.lessonsTotal) n += XP_SOURCES.course.points;
	return n;
}
