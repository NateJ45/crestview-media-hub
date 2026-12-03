// The Academy Library (docs/ACADEMY-PLAN.md phase 3, DESIGN.md "Library"): courses, guides,
// practice and Churchfront in ONE list behind kind chips and job chips. A view over what
// already exists: guides keep their /wiki slugs, courses their /my/learn/c addresses. Pure, so
// the page and the tests share it.
import { TRAINING_INFO, TRAINING_JOBS, type TrainingJob } from './admin-info.js';
import { DRILLS, drillHref } from './practice/drills.js';
import { TRAINERS } from './trainers.js';
import { readWord, type Reading } from './reading.js';

export const LIBRARY_KINDS = [
	{ id: 'all', label: 'All' },
	{ id: 'course', label: 'Courses' },
	{ id: 'guide', label: 'Guides' },
	{ id: 'practice', label: 'Practice' },
	{ id: 'churchfront', label: 'Churchfront' }
] as const;
export type LibraryKind = Exclude<(typeof LIBRARY_KINDS)[number]['id'], 'all'>;
export type LibraryKindFilter = LibraryKind | 'all';

/** The semantics key (icon, hue, word) of each kind. */
export const KIND_SEM: Record<LibraryKind, string> = {
	course: 'courses',
	guide: 'guides',
	practice: 'practice',
	churchfront: 'find-video'
};
const KIND_WORD: Record<LibraryKind, string> = {
	course: 'Course',
	guide: 'Guide',
	practice: 'Practice',
	churchfront: 'Video library'
};

export interface LibraryItem {
	kind: LibraryKind;
	id: string;
	title: string;
	summary: string;
	href: string;
	/** Training jobs it belongs to; empty for everyone. */
	jobs: TrainingJob[];
	/** A short status ("Passed", "In progress"), or ''. */
	state: string;
}

/** The guide sections of each job (slugs are permanent; `creative` is Photo and Video). */
const SECTION_JOBS: Record<string, TrainingJob[]> = {
	sound: ['sound'],
	slides: ['pro'],
	stream: ['stream'],
	cameras: ['camera'],
	creative: ['photo', 'video']
};

/** The jobs a guide belongs to: its section, else the jobs it is tagged with. */
export function guideJobs(page: { slug: string; jobs?: readonly string[] }): TrainingJob[] {
	const top = page.slug.split('/')[0] ?? '';
	if (SECTION_JOBS[top]) return SECTION_JOBS[top];
	return (page.jobs ?? []).filter((j): j is TrainingJob =>
		(TRAINING_JOBS as readonly string[]).includes(j)
	);
}

export const isKind = (v: unknown): v is LibraryKind =>
	LIBRARY_KINDS.some((k) => k.id !== 'all' && k.id === v);
export const isTrainingJob = (v: unknown): v is TrainingJob =>
	(TRAINING_JOBS as readonly string[]).includes(String(v));

/** The filter from the address: `?kind=`, `?job=` and `?q=`, anything unknown ignored. */
export function libraryQuery(params: Pick<URLSearchParams, 'get'>): {
	kind: LibraryKindFilter;
	job: TrainingJob | null;
	q: string;
} {
	const kind = params.get('kind');
	const job = params.get('job');
	return {
		kind: isKind(kind) ? kind : 'all',
		job: isTrainingJob(job) ? job : null,
		q: (params.get('q') ?? '').trim().slice(0, 80)
	};
}

/** The address of a filter, keeping only what is set. */
export function libraryHref(f: { kind?: LibraryKindFilter; job?: TrainingJob | null }): string {
	const p = new URLSearchParams();
	if (f.kind && f.kind !== 'all') p.set('kind', f.kind);
	if (f.job) p.set('job', f.job);
	const s = p.toString();
	return `/my/learn/library${s ? `?${s}` : ''}`;
}

/** Items of this kind and job whose words hold every typed word. Order is kept. */
export function filterLibrary(
	items: readonly LibraryItem[],
	f: { kind: LibraryKindFilter; job: TrainingJob | null; q: string }
): LibraryItem[] {
	const words = f.q.toLowerCase().split(/\s+/).filter(Boolean);
	return items.filter((i) => {
		if (f.kind !== 'all' && i.kind !== f.kind) return false;
		// A job filter keeps that job's items and the ones for everyone.
		if (f.job && i.jobs.length && !i.jobs.includes(f.job)) return false;
		if (!words.length) return true;
		const text = `${i.title} ${i.summary} ${i.jobs.map((j) => TRAINING_INFO[j].job).join(' ')}`;
		return words.every((w) => text.toLowerCase().includes(w));
	});
}

/** One line under the title: the kind, the job words and the state. */
export function itemMeta(i: LibraryItem): string {
	const jobs = i.jobs.map((j) => TRAINING_INFO[j].job).join(', ');
	return [KIND_WORD[i.kind], jobs, i.state].filter(Boolean).join(' · ');
}

/** A guide's state in the Library: blank until you start it, then "37% read" or "Read". */
export const guideState = (r: Pick<Reading, 'percent' | 'readAt'> | undefined): string =>
	r && (r.percent > 0 || r.readAt) ? readWord(r) : '';

const COURSE_STATE: Record<string, string> = {
	'not-started': '',
	started: 'In progress',
	'lessons-done': 'Quiz to take',
	passed: 'Passed'
};

/**
 * Every item, in the Library's order: courses, practice, guides (in tree order), Churchfront.
 * `practice` is whether the person may open drills and trainers (`practice.play`).
 */
export function libraryItems(input: {
	courses: readonly {
		slug: string;
		title: string;
		summary: string;
		job: string | null;
		progress: { state: string; passed?: boolean };
	}[];
	guides: readonly {
		id?: string;
		slug: string;
		title: string;
		summary: string;
		jobs?: readonly string[];
	}[];
	practice: boolean;
	/** Your own reading by page id: guides show "37% read" or "Read" (nothing before you start). */
	reading?: ReadonlyMap<string, Pick<Reading, 'percent' | 'readAt'>>;
}): LibraryItem[] {
	const courses: LibraryItem[] = input.courses.map((c) => ({
		kind: 'course',
		id: `course:${c.slug}`,
		title: c.title,
		summary: c.summary,
		href: `/my/learn/c/${c.slug}`,
		jobs: isTrainingJob(c.job) ? [c.job] : [],
		state: c.progress.passed ? 'Passed' : (COURSE_STATE[c.progress.state] ?? '')
	}));
	const practice: LibraryItem[] = input.practice
		? [
				...TRAINERS.map((t): LibraryItem => ({
					kind: 'practice',
					id: `trainer:${t.id}`,
					title: t.title,
					summary: t.line,
					href: t.href,
					jobs: t.jobs.filter(isTrainingJob),
					state: ''
				})),
				...DRILLS.map((d): LibraryItem => ({
					kind: 'practice',
					id: `drill:${d.id}`,
					title: d.title,
					summary: d.skill,
					href: drillHref(d),
					jobs: d.paths.filter(isTrainingJob),
					state: ''
				}))
			]
		: [];
	const guides: LibraryItem[] = input.guides.map((g) => ({
		kind: 'guide',
		id: `guide:${g.slug}`,
		title: g.title,
		summary: g.summary,
		href: `/wiki/${g.slug}`,
		jobs: guideJobs(g),
		state: guideState(g.id ? input.reading?.get(g.id) : undefined)
	}));
	const churchfront: LibraryItem = {
		kind: 'churchfront',
		id: 'churchfront',
		title: 'Churchfront',
		summary:
			'A video training library for church sound, camera and streaming. Crestview has an account.',
		href: '/my/learn/library?kind=churchfront',
		jobs: [],
		state: ''
	};
	return [...courses, ...practice, ...guides, churchfront];
}
