// Badges: a registry of things a person has done, each a pure rule over the same derived facts
// XP uses (src/lib/xp.ts). Never stored: a badge is "earned" while its rule holds, so past
// work counts on day one and nothing drifts. Only the person's own set is ever built; no
// counts across people, no feed. A few are hidden until earned. Emblems are drawn by
// `BadgeEmblem.svelte` from `tier` (shape) and `glyph` (an Icon name) in the badge's colour.
import { liveJobNames } from '#lib/job-names.js';
import { TRAINING_JOBS, type TrainingJob } from './admin-info.js';
import { selfTicked } from './training-paths.js';
import { yearsOnTeam } from './milestones.js';
import { levelFor, passInfo, type GameHue, type XpFacts } from './xp.js';

export type BadgeTier = 'bronze' | 'silver' | 'gold' | 'crown';

export const TIERS: Record<BadgeTier, { label: string; hue: GameHue; shape: string }> = {
	bronze: { label: 'Bronze', hue: 'bronze', shape: 'disc' },
	silver: { label: 'Silver', hue: 'slate', shape: 'square' },
	gold: { label: 'Gold', hue: 'gold', shape: 'hex' },
	crown: { label: 'Crown', hue: 'orchid', shape: 'crest' }
};
export const TIER_ORDER: readonly BadgeTier[] = ['bronze', 'silver', 'gold', 'crown'];

/** The booth jobs the Training tab tracks; Photo and Video belong to the Creative team. */
export const BOOTH_JOBS: readonly TrainingJob[] = ['sound', 'pro', 'stream', 'camera'];

export interface BadgeFacts {
	xp: number;
	level: number;
	lessons: number;
	quizPasses: number;
	firstTryPasses: number;
	perfectQuiz: boolean;
	coursesFinished: number;
	coursesTotal: number;
	steps: number;
	signedSteps: number;
	pathsDone: number;
	trainedJobs: TrainingJob[];
	sundays: number;
	/** Whole years since the first Sunday served (from the rota mirror), as of today. */
	yearsOn: number;
	/** Served on a service day in December. */
	advent: boolean;
	/** Practice drills played at least once, passed once, and run cleanly. */
	drillsTried: number;
	drillsClean: number;
	/** Coordinator thanks received, by reason id. */
	thanks: Record<string, number>;
	/** Guides read to the end. */
	guidesRead: number;
}

export function badgeFacts(f: XpFacts, xp: number, today = ''): BadgeFacts {
	let quizPasses = 0;
	let firstTryPasses = 0;
	let perfectQuiz = false;
	let coursesFinished = 0;
	for (const c of f.courses) {
		const { first, firstTry } = passInfo(c.attempts);
		if (!first) continue;
		quizPasses++;
		if (firstTry) firstTryPasses++;
		if (c.attempts.some((a) => a.score >= 100)) perfectQuiz = true;
		if (c.lessonsTotal > 0 && c.lessonsDone >= c.lessonsTotal) coursesFinished++;
	}
	const sundays = new Set(f.sundays);
	return {
		xp,
		level: levelFor(xp).def.level,
		lessons: f.lessons.length,
		quizPasses,
		firstTryPasses,
		perfectQuiz,
		coursesFinished,
		coursesTotal: f.courses.length,
		steps: f.steps.filter((s) => s.kind !== 'course').length,
		signedSteps: f.steps.filter((s) => !selfTicked(s.kind) && s.kind !== 'course').length,
		pathsDone: f.paths.filter((p) => p.total > 0 && p.done >= p.total).length,
		trainedJobs: TRAINING_JOBS.filter((j) => f.training[j] === 'Trained'),
		sundays: sundays.size,
		yearsOn: yearsOnTeam([...sundays].sort()[0] ?? '', today),
		advent: [...sundays].some((d) => d.slice(5, 7) === '12'),
		drillsTried: f.drills.length,
		drillsClean: f.drills.filter((d) => d.cleanAt).length,
		guidesRead: new Set(f.guidesRead.map((g) => g.pageId)).size,
		thanks: f.thanks.reduce<Record<string, number>>(
			(n, t) => ((n[t.reason] = (n[t.reason] ?? 0) + 1), n),
			{}
		)
	};
}

export type BadgeGroup =
	| 'firsts'
	| 'jobs'
	| 'breadth'
	| 'learning'
	| 'service'
	| 'levels'
	| 'practice'
	| 'thanks'
	| 'hidden';

export const BADGE_GROUPS: { id: BadgeGroup; label: string }[] = [
	{ id: 'firsts', label: 'Firsts' },
	{ id: 'jobs', label: 'Jobs' },
	{ id: 'breadth', label: 'Breadth' },
	{ id: 'learning', label: 'Learning' },
	{ id: 'service', label: 'Service' },
	{ id: 'levels', label: 'Levels' },
	{ id: 'practice', label: 'Practice' },
	{ id: 'thanks', label: 'Thanks' },
	{ id: 'hidden', label: 'Hidden' }
];

export interface Badge {
	id: string;
	name: string;
	/** One line: how to earn it. Hidden badges show this only once earned. */
	how: string;
	tier: BadgeTier;
	group: BadgeGroup;
	/** An Icon name drawn inside the emblem. */
	glyph: string;
	/** A job's tone token ('sound', 'pp'...) when the badge belongs to one job. */
	job?: TrainingJob;
	hidden?: boolean;
	rule: (f: BadgeFacts) => boolean;
}

const JOB_NAME: Record<TrainingJob, string> = liveJobNames({
	sound: 'Sound',
	pro: 'ProPresenter',
	stream: 'Stream',
	camera: 'Camera',
	photo: 'Photo',
	video: 'Video'
});
const JOB_GLYPH: Record<TrainingJob, string> = {
	sound: 'mic',
	pro: 'slides',
	stream: 'live',
	camera: 'camera',
	photo: 'camera',
	video: 'video'
};

const trainedOn = (job: TrainingJob): Badge => ({
	id: `trained-${job}`,
	get name() {
		return `${JOB_NAME[job]} trained`;
	},
	get how() {
		return `Be signed off as Trained on ${JOB_NAME[job]}.`;
	},
	tier: 'silver',
	group: 'jobs',
	glyph: JOB_GLYPH[job],
	job,
	rule: (f) => f.trainedJobs.includes(job)
});

/** Thanks received for the given reasons, or for any reason when none is named. */
const thanked = (f: BadgeFacts, ...reasons: string[]) =>
	(reasons.length ? reasons : Object.keys(f.thanks)).reduce((n, r) => n + (f.thanks[r] ?? 0), 0);

const boothCount = (f: BadgeFacts) => f.trainedJobs.filter((j) => BOOTH_JOBS.includes(j)).length;

export const BADGES: readonly Badge[] = [
	// Firsts
	{
		id: 'first-step',
		name: 'First step',
		how: 'Tick your first step on a job path.',
		tier: 'bronze',
		group: 'firsts',
		glyph: 'route',
		rule: (f) => f.steps >= 1
	},
	{
		id: 'first-lesson',
		name: 'First lesson',
		how: 'Finish a lesson in any course.',
		tier: 'bronze',
		group: 'firsts',
		glyph: 'play',
		rule: (f) => f.lessons >= 1
	},
	{
		id: 'first-quiz',
		name: 'First exam pass',
		how: 'Pass a final exam.',
		tier: 'bronze',
		group: 'firsts',
		glyph: 'check',
		rule: (f) => f.quizPasses >= 1
	},
	{
		id: 'first-signoff',
		name: 'Signed off',
		how: 'Have a leader sign off a Sunday step.',
		tier: 'bronze',
		group: 'firsts',
		glyph: 'clipboard',
		rule: (f) => f.signedSteps >= 1
	},
	{
		id: 'first-sunday',
		name: 'First Sunday',
		how: 'Serve on your first Sunday.',
		tier: 'bronze',
		group: 'firsts',
		glyph: 'calendar',
		rule: (f) => f.sundays >= 1
	},
	// Jobs, each in the job's colour
	...(['sound', 'pro', 'stream', 'camera', 'photo', 'video'] as const).map(trainedOn),
	// Breadth
	{
		id: 'two-jobs',
		name: 'Two desks',
		how: 'Be Trained on two booth jobs.',
		tier: 'silver',
		group: 'breadth',
		glyph: 'jobs',
		rule: (f) => boothCount(f) >= 2
	},
	{
		id: 'three-jobs',
		name: 'Three desks',
		how: 'Be Trained on three booth jobs.',
		tier: 'gold',
		group: 'breadth',
		glyph: 'jobs',
		rule: (f) => boothCount(f) >= 3
	},
	{
		id: 'all-booth',
		name: 'Whole booth',
		how: 'Be Trained on all four booth jobs.',
		tier: 'crown',
		group: 'breadth',
		glyph: 'team',
		rule: (f) => boothCount(f) >= BOOTH_JOBS.length
	},
	// Learning
	{
		id: 'first-try',
		name: 'Clean first go',
		how: 'Pass a final exam on your first try.',
		tier: 'bronze',
		group: 'learning',
		glyph: 'target',
		rule: (f) => f.firstTryPasses >= 1
	},
	{
		id: 'perfect-quiz',
		name: 'Full marks',
		how: 'Score 100 on a final exam.',
		tier: 'silver',
		group: 'learning',
		glyph: 'target',
		rule: (f) => f.perfectQuiz
	},
	{
		id: 'course-1',
		name: 'Course finished',
		how: 'Do every lesson of a course and pass its final exam.',
		tier: 'bronze',
		group: 'learning',
		glyph: 'layers',
		rule: (f) => f.coursesFinished >= 1
	},
	{
		id: 'courses-3',
		name: 'Three courses',
		how: 'Finish three courses.',
		tier: 'silver',
		group: 'learning',
		glyph: 'layers',
		rule: (f) => f.coursesFinished >= 3
	},
	{
		id: 'courses-all',
		name: 'Every course',
		how: 'Finish every course you can see.',
		tier: 'gold',
		group: 'learning',
		glyph: 'book',
		rule: (f) => f.coursesTotal > 1 && f.coursesFinished >= f.coursesTotal
	},
	{
		id: 'guide-first',
		name: 'Read it through',
		how: 'Read a guide all the way to the end.',
		tier: 'bronze',
		group: 'learning',
		glyph: 'book',
		rule: (f) => f.guidesRead >= 1
	},
	{
		id: 'guides-10',
		name: 'Well read',
		how: 'Read ten guides all the way to the end.',
		tier: 'silver',
		group: 'learning',
		glyph: 'layers',
		rule: (f) => f.guidesRead >= 10
	},
	{
		id: 'path-done',
		name: 'Path complete',
		how: 'Tick every step of a job path.',
		tier: 'silver',
		group: 'learning',
		glyph: 'flag',
		rule: (f) => f.pathsDone >= 1
	},
	// Service
	{
		id: 'sundays-5',
		name: 'Five Sundays',
		how: 'Serve on five Sundays.',
		tier: 'bronze',
		group: 'service',
		glyph: 'calendar',
		rule: (f) => f.sundays >= 5
	},
	{
		id: 'sundays-10',
		name: 'Ten Sundays',
		how: 'Serve on ten Sundays.',
		tier: 'silver',
		group: 'service',
		glyph: 'calendar',
		rule: (f) => f.sundays >= 10
	},
	{
		id: 'sundays-25',
		name: 'Twenty-five Sundays',
		how: 'Serve on twenty-five Sundays.',
		tier: 'gold',
		group: 'service',
		glyph: 'calendar',
		rule: (f) => f.sundays >= 25
	},
	{
		id: 'sundays-50',
		name: 'Fifty Sundays',
		how: 'Serve on fifty Sundays.',
		tier: 'crown',
		group: 'service',
		glyph: 'calendar',
		rule: (f) => f.sundays >= 50
	},
	{
		id: 'sundays-100',
		name: 'One hundred Sundays',
		how: 'Serve on one hundred Sundays.',
		tier: 'crown',
		group: 'service',
		glyph: 'calendar',
		rule: (f) => f.sundays >= 100
	},
	{
		id: 'year-1',
		name: 'A year on the team',
		how: 'Be a year on from your first Sunday on the schedule.',
		tier: 'gold',
		group: 'service',
		glyph: 'calendar',
		rule: (f) => f.yearsOn >= 1
	},
	// Levels
	{
		id: 'level-5',
		name: 'Mainstay',
		how: 'Reach level 5.',
		tier: 'silver',
		group: 'levels',
		glyph: 'bolt',
		rule: (f) => f.level >= 5
	},
	{
		id: 'level-10',
		name: 'Pillar',
		how: 'Reach level 10.',
		tier: 'crown',
		group: 'levels',
		glyph: 'trophy',
		rule: (f) => f.level >= 10
	},
	// Practice: warm-ups. Earned by playing; nothing ever asks anyone to.
	{
		id: 'drill-first',
		name: 'Warmed up',
		how: 'Finish any practice drill.',
		tier: 'bronze',
		group: 'practice',
		glyph: 'play',
		rule: (f) => f.drillsTried >= 1
	},
	{
		id: 'drills-all',
		name: 'Tried them all',
		how: 'Try five different practice drills.',
		tier: 'silver',
		group: 'practice',
		glyph: 'layers',
		rule: (f) => f.drillsTried >= 5
	},
	{
		id: 'drill-clean',
		name: 'Clean run',
		how: 'Get every part of a drill right in one round.',
		tier: 'bronze',
		group: 'practice',
		glyph: 'target',
		rule: (f) => f.drillsClean >= 1
	},
	{
		id: 'drills-clean-all',
		name: 'Clean sweep',
		how: 'Have a clean run on five different drills.',
		tier: 'gold',
		group: 'practice',
		glyph: 'trophy',
		rule: (f) => f.drillsClean >= 5
	},
	// Thanks from coordinators
	{
		id: 'thanks-first',
		name: 'Thanked',
		how: 'Be thanked by a leader.',
		tier: 'bronze',
		group: 'thanks',
		glyph: 'medal',
		rule: (f) => thanked(f) >= 1
	},
	{
		id: 'thanks-steady',
		name: 'Steady hand',
		how: 'Three thanks for stepping in or staying calm.',
		tier: 'silver',
		group: 'thanks',
		glyph: 'target',
		rule: (f) => thanked(f, 'stepped-in', 'calm') >= 3
	},
	{
		id: 'thanks-team',
		name: 'Team player',
		how: 'Three thanks for helping others, great service or behind the scenes.',
		tier: 'silver',
		group: 'thanks',
		glyph: 'team',
		rule: (f) => thanked(f, 'taught', 'great', 'backstage') >= 3
	},
	// Hidden: shown as "Hidden" until earned
	{
		id: 'bookworm',
		name: 'Bookworm',
		how: 'Finish twenty-five lessons.',
		tier: 'silver',
		group: 'hidden',
		glyph: 'book',
		hidden: true,
		rule: (f) => f.lessons >= 25
	},
	{
		id: 'advent',
		name: 'Advent crew',
		how: 'Serve on a Sunday in December.',
		tier: 'bronze',
		group: 'hidden',
		glyph: 'bell',
		hidden: true,
		rule: (f) => f.advent
	},
	{
		id: 'whole-crew',
		name: 'Whole crew',
		how: 'Be Trained on all six jobs, booth and Creative.',
		tier: 'crown',
		group: 'hidden',
		glyph: 'team',
		hidden: true,
		rule: (f) => f.trainedJobs.length >= TRAINING_JOBS.length
	}
];

export const badgeById = (id: string): Badge | undefined => BADGES.find((b) => b.id === id);

/** Ids of every badge whose rule holds now, in registry order. */
export function earnedBadges(f: BadgeFacts): string[] {
	return BADGES.filter((b) => b.rule(f)).map((b) => b.id);
}

/** A counted goal toward a badge: "3 of 5 Sundays". */
export interface BadgeGoal {
	id: string;
	have: number;
	need: number;
	/** What is being counted, plural: "Sundays". */
	unit: string;
}

/**
 * The badges that are a number to reach, with the person's number now. Only these can be
 * "close to earning"; a badge that is a single act (First quiz pass) has no bar. Own facts
 * only: nothing here compares anyone with anyone.
 */
export function badgeGoals(f: BadgeFacts): BadgeGoal[] {
	const g = (id: string, have: number, need: number, unit: string): BadgeGoal => ({
		id,
		have: Math.min(have, need),
		need,
		unit
	});
	return [
		g('two-jobs', boothCount(f), 2, 'booth jobs Trained'),
		g('three-jobs', boothCount(f), 3, 'booth jobs Trained'),
		g('all-booth', boothCount(f), BOOTH_JOBS.length, 'booth jobs Trained'),
		g('whole-crew', f.trainedJobs.length, TRAINING_JOBS.length, 'jobs Trained'),
		g('courses-3', f.coursesFinished, 3, 'courses finished'),
		g('sundays-5', f.sundays, 5, 'Sundays'),
		g('sundays-10', f.sundays, 10, 'Sundays'),
		g('sundays-25', f.sundays, 25, 'Sundays'),
		g('sundays-50', f.sundays, 50, 'Sundays'),
		g('sundays-100', f.sundays, 100, 'Sundays'),
		g('level-5', f.level - 1, 4, 'levels climbed'),
		g('level-10', f.level - 1, 9, 'levels climbed'),
		g('drills-all', f.drillsTried, 5, 'drills tried'),
		g('drills-clean-all', f.drillsClean, 5, 'clean drills'),
		g('guides-10', f.guidesRead, 10, 'guides read'),
		g('thanks-steady', thanked(f, 'stepped-in', 'calm'), 3, 'thanks'),
		g('thanks-team', thanked(f, 'taught', 'great', 'backstage'), 3, 'thanks'),
		g('bookworm', f.lessons, 25, 'lessons')
	];
}

/**
 * Up to `limit` badges not yet earned that the person has started on, nearest first. A goal
 * with nothing done yet is not "close", and a hidden badge never shows early.
 */
export function closeToEarning(f: BadgeFacts, earned: readonly string[], limit = 4): BadgeGoal[] {
	const have = new Set(earned);
	return badgeGoals(f)
		.filter((x) => !have.has(x.id) && x.have > 0 && x.have < x.need && !badgeById(x.id)?.hidden)
		.sort((a, b) => b.have / b.need - a.have / a.need || a.need - b.need)
		.slice(0, limit);
}
