// What makes finishing feel good, without shame: a weekly rhythm (not a daily streak: people
// serve every few weeks), milestones you keep, and team totals (never a ranking). Pure.
import type { CourseProgress } from './courses.js';

/** Monday 00:00 UTC of the week holding `d`, as YYYY-MM-DD. */
export function weekOf(d: Date): string {
	const x = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
	const day = (x.getUTCDay() + 6) % 7; // Monday = 0
	x.setUTCDate(x.getUTCDate() - day);
	return x.toISOString().slice(0, 10);
}

export interface RhythmWeek {
	/** Monday, YYYY-MM-DD. */
	week: string;
	/** Lessons ticked and quizzes taken that week. */
	count: number;
	current: boolean;
}

/** The last `n` weeks, oldest first, with how much learning happened in each. */
export function rhythm(activity: string[], now = new Date(), n = 6): RhythmWeek[] {
	const counts = new Map<string, number>();
	for (const at of activity) {
		const d = new Date(at);
		if (Number.isNaN(d.getTime())) continue;
		const w = weekOf(d);
		counts.set(w, (counts.get(w) ?? 0) + 1);
	}
	const thisWeek = weekOf(now);
	const out: RhythmWeek[] = [];
	for (let i = n - 1; i >= 0; i--) {
		const d = new Date(`${thisWeek}T00:00:00Z`);
		d.setUTCDate(d.getUTCDate() - i * 7);
		const week = d.toISOString().slice(0, 10);
		out.push({ week, count: counts.get(week) ?? 0, current: i === 0 });
	}
	return out;
}

/** Words for the rhythm, always kind: a quiet week is just a quiet week. */
export function rhythmWords(weeks: RhythmWeek[]): string {
	const now = weeks.at(-1)?.count ?? 0;
	const active = weeks.filter((w) => w.count > 0).length;
	if (now > 0) return `${now} ${now === 1 ? 'thing' : 'things'} done this week. Nice work.`;
	if (active > 0) return 'A quiet week so far. Pick up where you left off whenever you like.';
	return 'Ten minutes is enough for a lesson. Start whenever suits you.';
}

export interface Milestone {
	id: string;
	label: string;
	/** What earned it, in a few words. */
	detail: string;
	earned: boolean;
	at: string | null;
}

/**
 * Milestones you keep: your first lesson, first quiz passed, each course finished, and every
 * course for one of your jobs. Earned ones first (oldest first), then the next few to aim for.
 */
export function milestones(
	courses: { slug: string; title: string; job: string | null }[],
	progress: Record<string, CourseProgress>,
	firstLessonAt: string | null,
	myJobs: string[] = []
): Milestone[] {
	const list: Milestone[] = [];
	list.push({
		id: 'first-lesson',
		label: 'First lesson',
		detail: firstLessonAt ? 'You finished a lesson' : 'Finish any lesson',
		earned: !!firstLessonAt,
		at: firstLessonAt
	});
	const passes = courses
		.map((c) => ({ c, at: progress[c.slug]?.passedAt ?? null }))
		.filter((x) => x.at)
		.sort((a, b) => a.at!.localeCompare(b.at!));
	list.push({
		id: 'first-pass',
		label: 'First quiz passed',
		detail: passes[0] ? passes[0].c.title : 'Pass any course quiz',
		earned: passes.length > 0,
		at: passes[0]?.at ?? null
	});
	for (const c of courses) {
		const p = progress[c.slug];
		list.push({
			id: `course:${c.slug}`,
			label: `Finished ${c.title.split(':')[0]}`,
			detail: c.title,
			earned: !!p?.passed,
			at: p?.passedAt ?? null
		});
	}
	for (const job of [...new Set(myJobs)]) {
		const forJob = courses.filter((c) => c.job === job);
		if (!forJob.length) continue;
		const ats = forJob.map((c) => progress[c.slug]?.passedAt ?? null);
		const all = ats.every(Boolean);
		list.push({
			id: `job:${job}`,
			label: 'Every course for your job',
			detail: forJob.map((c) => c.title.split(':')[0]).join(', '),
			earned: all,
			at: all ? (ats as string[]).sort().at(-1)! : null
		});
	}
	const earned = list
		.filter((m) => m.earned)
		.sort((a, b) => (a.at ?? '').localeCompare(b.at ?? ''));
	const next = list.filter((m) => !m.earned);
	return [...earned, ...next];
}
