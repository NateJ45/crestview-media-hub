// The game layer on the server (docs/DESIGN.md "Game layer"). Builds one person's XpFacts from
// tables that already exist, derives XP, level, badges and quests with the pure modules, and
// keeps the little that is stored: `xp_seen` (the level and badges already celebrated, and the
// reward choice). Only ever the signed-in person's own numbers (personKey); nothing here ranks
// people or reads anyone else. XP never touches the Sheet or the Training tab.
import { TRAINING_JOBS, TRAINING_INFO, type TrainingJob } from '#lib/admin-info.js';
import { badgeFacts, earnedBadges, type BadgeFacts } from '#lib/badges.js';
import { can, type AnyRole } from '#lib/capabilities.js';
import { SLOT_KEYS } from '#lib/rota-types.js';
import {
	DEFAULT_REWARD,
	effectiveReward,
	frameUnlocked,
	accentUnlocked,
	isAccent,
	isFrame,
	type RewardChoice
} from '#lib/rewards.js';
import {
	levelFor,
	nextQuests,
	trainedLevel,
	xpEvents,
	xpHistory,
	xpTotals,
	emptyFacts,
	type LevelInfo,
	type Quest,
	type QuestInput,
	type XpEvent,
	type XpFacts,
	type XpPoint,
	type XpTotals
} from '#lib/xp.js';
import { loadCourses } from './academy.js';
import { seatWhere } from './av-seats-sql.js';
import { listPeople, listTraining } from './db.js';
import { jobPaths, type JobPath } from './people-profile.js';
import { passedCourses, lessonTitles } from './courses.js';
import { livePaths, progressFor, trainingRow } from './training-paths.js';
import { drillResults, practiceWeeks } from './practice.js';
import { thanksFor } from './thanks.js';
import { guidesRead } from './reading.js';
import { shootsUploaded } from './shoots.js';

const snake = (k: string) => k.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);
const SLOT_COLUMNS = SLOT_KEYS.map(snake);

/** Distinct past service days (regular rows only) on which the person held any job. */
export async function sundaysServed(
	db: D1Database,
	rota: string,
	today: string
): Promise<string[]> {
	const name = rota.trim();
	if (!name) return [];
	const where = [
		...SLOT_COLUMNS.map((c) => `${c} = ?`),
		// Seats past the old columns (src/lib/slots.ts).
		seatWhere('value = ?')
	].join(' OR ');
	const { results } = await db
		.prepare(
			`SELECT DISTINCT substr(date, 1, 10) AS d FROM services
			 WHERE special = 0 AND date < ? AND (${where}) ORDER BY d`
		)
		.bind(today, ...SLOT_COLUMNS.map(() => name), name)
		.all<{ d: string }>();
	return results.map((r) => r.d);
}

export interface XpWho {
	/** personKey: the rota name, or guest:<id>. */
	person: string;
	/** The rota name for people with Sundays, else null. */
	rota: string | null;
	roles: readonly AnyRole[];
	today: string;
}

export interface XpBundle {
	facts: XpFacts;
	quests: Quest[];
	/** The person's job paths, worked out once here so the Academy does not read them again. */
	paths: JobPath[];
	/** The courses read the game layer already did, so the Academy does not read them again. */
	courseRead: Awaited<ReturnType<typeof loadCourses>>;
}

/** Everything the game layer reads for one person, read-only. */
export async function loadXpFacts(db: D1Database, who: XpWho): Promise<XpBundle> {
	const facts = emptyFacts();
	const onTeam = !!who.rota && can(who.roles, 'team.enter');
	// Four independent reads, started together: the courses, the rota and path side, practice,
	// and thanks. (They used to run one after the other, which is what made the Academy slow.)
	const rotaReads = onTeam
		? Promise.all([
				listPeople(db),
				listTraining(db),
				livePaths(db, { retired: true }),
				progressFor(db, who.rota!),
				passedCourses(db, who.rota!),
				sundaysServed(db, who.rota!, who.today)
			])
		: null;
	const practiceReads = can(who.roles, 'practice.play')
		? Promise.all([drillResults(db, who.person), practiceWeeks(db, who.person)])
		: null;
	const thanksRead =
		who.rota && can(who.roles, 'thanks.receive') ? thanksFor(db, who.rota, 1000) : null;
	// Guides read to the end (docs/REFERENCE.md "Reading progress"): the person's own rows only.
	const readingRead = can(who.roles, 'guides.read')
		? guidesRead(db, who.person).catch(() => [])
		: null;
	// Shoots covered and uploaded (docs/REFERENCE.md "Shoot board"): claims are keyed by the rota name, so only
	// people on the rota (team.enter, never a typed guest name). Not shoots.read: narrowing who sees
	// the board must never lower XP already earned.
	const shootsRead =
		who.rota && can(who.roles, 'team.enter') ? shootsUploaded(db, who.rota).catch(() => []) : null;
	const [course, rotaData, practiceData, thanks, reads, shoots] = await Promise.all([
		loadCourses(db, who.roles, who.person),
		rotaReads,
		practiceReads,
		thanksRead,
		readingRead,
		shootsRead
	]);
	const slugs = new Set(course.courses.map((c) => c.slug));
	const meta = new Map(course.courses.map((c) => [c.slug, c.meta]));

	facts.lessons = course.marks
		.filter(
			(m) => slugs.has(m.course) && meta.get(m.course)!.lessons.some((l) => l.id === m.lessonId)
		)
		.map((m) => ({ course: m.course, lessonId: m.lessonId, at: m.doneAt }));
	facts.courses = course.courses.map((c) => ({
		slug: c.slug,
		job: c.meta.job ?? null,
		lessonsTotal: c.meta.lessons.length,
		lessonsDone: course.progress[c.slug].done,
		attempts: course.tries.filter((a) => a.course === c.slug)
	}));

	const pathQuest: QuestInput['paths'] = [];
	let pathList: JobPath[] = [];
	if (rotaData) {
		const rota = who.rota!;
		const [people, training, paths, marks, passed, sundays] = rotaData;
		const me = people.find((p) => p.rota === rota);
		const row = me ? trainingRow(training, me) : undefined;
		const tab = Object.fromEntries(TRAINING_JOBS.map((j) => [j, row?.[j] ?? ''])) as Record<
			TrainingJob,
			string
		>;
		pathList = jobPaths(paths, marks, tab, passed);
		for (const p of pathList) {
			let lastAt = '';
			for (const s of p.steps) {
				if (!s.mark) continue;
				facts.steps.push({ job: p.job, stepId: s.id, kind: s.kind, at: s.mark.doneAt });
				if (s.mark.doneAt > lastAt) lastAt = s.mark.doneAt;
			}
			facts.paths.push({ job: p.job, total: p.total, done: p.done, lastAt });
			const level = trainedLevel(p.job, tab[p.job], p.total > 0 && p.done >= p.total);
			if (level) facts.training[p.job] = level;
			const next = p.steps.find((s) => s.id === p.nextId);
			pathQuest.push({
				job: p.job,
				label: TRAINING_INFO[p.job].job,
				level: level || tab[p.job],
				// A path nobody has begun is not offered as a quest unless it is being learned.
				next:
					next && (p.done > 0 || tab[p.job] === 'Training')
						? { id: next.id, title: next.title, kind: next.kind }
						: null
			});
		}
		facts.sundays = sundays;
	}

	if (reads) facts.guidesRead = reads;
	if (shoots) facts.shoots = shoots;
	// Practice and thanks: the person's own rows only. Neither ever touches training.
	if (practiceData) {
		const [drills, weeks] = practiceData;
		facts.drills = drills.map((d) => ({
			drill: d.drill,
			firstPassAt: d.firstPassAt,
			cleanAt: d.cleanAt
		}));
		facts.practiceWeeks = weeks;
	}
	if (thanks) {
		facts.thanks = thanks.map((t) => ({
			id: t.id,
			reason: t.reason,
			at: t.createdAt
		}));
	}

	const titles = course.list.some((c) => c.progress.state === 'started')
		? await lessonTitles(db)
		: new Map<string, { title: string; summary: string }>();
	const quests = nextQuests({
		paths: pathQuest,
		courses: course.courses.map((c) => {
			const pr = course.progress[c.slug];
			const lesson = pr.nextId ? c.meta.lessons.find((l) => l.id === pr.nextId) : undefined;
			return {
				slug: c.slug,
				title: c.title,
				state: pr.state,
				nextLessonId: pr.nextId,
				nextLessonTitle: lesson ? (titles.get(lesson.guide)?.title ?? '') : '',
				attempts: facts.courses.find((x) => x.slug === c.slug)!.attempts.length
			};
		})
	});
	return { facts, quests, paths: pathList, courseRead: course };
}

// ---------- stored ----------

export interface SeenRow {
	level: number;
	badges: string[];
	accent: string;
	frame: string;
	/** Celebrations turned off by the person (moments stay away; XP is untouched). */
	quiet: boolean;
}

export async function readXpSeen(db: D1Database, person: string): Promise<SeenRow | null> {
	const r = await db
		.prepare(`SELECT level, badges, accent, frame, quiet FROM xp_seen WHERE person = ?`)
		.bind(person)
		.first<{ level: number; badges: string; accent: string; frame: string; quiet: number }>();
	if (!r) return null;
	let badges: string[] = [];
	try {
		const v = JSON.parse(r.badges);
		if (Array.isArray(v)) badges = v.filter((x): x is string => typeof x === 'string');
	} catch {
		// A spoiled value: treat as nothing seen (a moment shows again, harmlessly).
	}
	return { level: r.level, badges, accent: r.accent, frame: r.frame, quiet: r.quiet === 1 };
}

/**
 * Celebrations off or back on: the person's own choice, the one stored thing here that may go
 * both ways. It silences the moment card only; XP, levels, badges and For you are unchanged.
 */
export async function setXpQuiet(
	db: D1Database,
	person: string,
	quiet: boolean,
	now = new Date()
): Promise<void> {
	await db
		.prepare(
			`INSERT INTO xp_seen (person, level, badges, accent, frame, quiet, updated_at)
			 VALUES (?, 1, '[]', ?, ?, ?, ?)
			 ON CONFLICT (person) DO UPDATE SET quiet = excluded.quiet, updated_at = excluded.updated_at`
		)
		.bind(person, DEFAULT_REWARD.accent, DEFAULT_REWARD.frame, quiet ? 1 : 0, now.toISOString())
		.run();
}

/**
 * The person has seen their moments: the stored level only moves up, badges only join. The
 * level and ids come from the server's own derivation, never from the form.
 */
export async function markXpSeen(
	db: D1Database,
	person: string,
	level: number,
	badges: readonly string[],
	now = new Date()
): Promise<void> {
	const have = await readXpSeen(db, person);
	const ids = [...new Set([...(have?.badges ?? []), ...badges])];
	await db
		.prepare(
			`INSERT INTO xp_seen (person, level, badges, accent, frame, updated_at) VALUES (?, ?, ?, ?, ?, ?)
			 ON CONFLICT (person) DO UPDATE SET
				level = MAX(xp_seen.level, excluded.level),
				badges = excluded.badges,
				updated_at = excluded.updated_at`
		)
		.bind(
			person,
			level,
			JSON.stringify(ids),
			have?.accent ?? DEFAULT_REWARD.accent,
			have?.frame ?? DEFAULT_REWARD.frame,
			now.toISOString()
		)
		.run();
}

export type RewardOutcome = { ok: true } | { ok: false; message: string };

/** Save the person's accent and frame, only ones their level has unlocked. */
export async function saveReward(
	db: D1Database,
	person: string,
	level: number,
	accent: unknown,
	frame: unknown,
	now = new Date()
): Promise<RewardOutcome> {
	if (!isAccent(accent) || !isFrame(frame)) return { ok: false, message: 'That is not a choice.' };
	if (!accentUnlocked(accent, level) || !frameUnlocked(frame, level))
		return { ok: false, message: 'That one is not unlocked yet.' };
	await db
		.prepare(
			`INSERT INTO xp_seen (person, level, badges, accent, frame, updated_at) VALUES (?, 1, '[]', ?, ?, ?)
			 ON CONFLICT (person) DO UPDATE SET accent = excluded.accent, frame = excluded.frame,
				updated_at = excluded.updated_at`
		)
		.bind(person, accent, frame, now.toISOString())
		.run();
	return { ok: true };
}

// ---------- the profile ----------

export interface XpProfile {
	total: number;
	level: LevelInfo;
	totals: XpTotals;
	events: XpEvent[];
	history: XpPoint[];
	badgeFacts: BadgeFacts;
	earned: string[];
	quests: Quest[];
	paths: JobPath[];
	courseRead: XpBundle['courseRead'];
	reward: RewardChoice;
	/** What to celebrate once: a level reached, and badges not yet shown. */
	moment: { level: number | null; badges: string[] };
	/** Celebrations are off: the frame draws no moment (For you still lists them). */
	quiet: boolean;
}

export function buildProfile(bundle: XpBundle, seen: SeenRow | null, today: string): XpProfile {
	const events = xpEvents(bundle.facts);
	const totals = xpTotals(events);
	const level = levelFor(totals.total);
	const bf = badgeFacts(bundle.facts, totals.total, today);
	const earned = earnedBadges(bf);
	const seenBadges = new Set(seen?.badges ?? []);
	const seenLevel = seen?.level ?? 1;
	return {
		total: totals.total,
		level,
		totals,
		events,
		history: xpHistory(events, today),
		badgeFacts: bf,
		earned,
		quests: bundle.quests,
		paths: bundle.paths,
		courseRead: bundle.courseRead,
		reward: effectiveReward(seen, level.def.level),
		moment: {
			level: level.def.level > seenLevel ? level.def.level : null,
			badges: earned.filter((id) => !seenBadges.has(id))
		},
		quiet: seen?.quiet ?? false
	};
}

const memo = new WeakMap<object, Promise<XpProfile>>();

/** One profile per request: the layout and the page share it through `owner` (locals). */
export function loadXp(owner: object, db: D1Database, who: XpWho): Promise<XpProfile> {
	let p = memo.get(owner);
	if (!p) {
		p = Promise.all([loadXpFacts(db, who), readXpSeen(db, who.person)]).then(([bundle, seen]) =>
			buildProfile(bundle, seen, who.today)
		);
		memo.set(owner, p);
	}
	return p;
}

/** The small, serialisable slice every team page carries (the rail's level and ring). */
export interface XpRail {
	level: number;
	title: string;
	xp: number;
	hue: string;
	accent: string;
	frame: string;
}

export const railSlice = (p: XpProfile): XpRail => ({
	level: p.level.def.level,
	title: p.level.def.title,
	xp: p.total,
	hue: p.level.def.hue,
	accent: p.reward.accent,
	frame: p.reward.frame
});
