// The Academy Library (docs/ACADEMY-PLAN.md phase 3, DESIGN.md "Library"): courses, guides,
// practice and Churchfront in ONE list behind kind chips and job chips. A view over what
// already exists: guides keep their /wiki slugs, courses their /my/learn/c addresses. Pure, so
// the page and the tests share it.
import { TRAINING_INFO, TRAINING_JOBS, type TrainingJob } from './admin-info.js';
import { jobKeyOf } from './catalog.js';
import { DRILLS, drillHref } from './practice/drills.js';
import { TRAINERS } from './trainers.js';
import { PANELS } from './panels/index.js';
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
	/** A course's level (Beginner, Intermediate, Advanced), for the shelf's order. */
	level?: string;
	/** A guide in the Troubleshooting section: the shelf's "Fix it" list, not "Learn". */
	fix?: boolean;
	/** A Worship team course: its own shelf, never "For everyone". */
	worship?: boolean;
}

/** The guide sections of each job (slugs are permanent; `creative` is Photo and Video). */
const SECTION_JOBS: Record<string, TrainingJob[]> = {
	sound: ['sound'],
	slides: ['pro'],
	stream: ['stream'],
	cameras: ['camera'],
	creative: ['photo', 'video']
};

/** The jobs a guide belongs to: its section, else the jobs it is tagged with (stored by colour
 *  stem, so "pp" is the slides and "cam" the cameras). */
export function guideJobs(page: { slug: string; jobs?: readonly string[] }): TrainingJob[] {
	const top = page.slug.split('/')[0] ?? '';
	if (SECTION_JOBS[top]) return SECTION_JOBS[top];
	return (page.jobs ?? [])
		.map(jobKeyOf)
		.filter((j): j is TrainingJob => (TRAINING_JOBS as readonly string[]).includes(j));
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
	'lessons-done': 'Exam to take',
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
		level?: string;
		/** The course's team (courseTeam); a worship course gets the Worship shelf. */
		team?: string;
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
	/** The ids of the drills you have passed: their rows say "Passed". */
	passed?: ReadonlySet<string>;
}): LibraryItem[] {
	const courses: LibraryItem[] = input.courses.map((c) => ({
		kind: 'course',
		id: `course:${c.slug}`,
		title: c.title,
		summary: c.summary,
		href: `/my/learn/c/${c.slug}`,
		jobs: isTrainingJob(c.job) ? [c.job] : [],
		level: c.level,
		...(c.team === 'worship' ? { worship: true } : {}),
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
				// The panel trainers (src/lib/panels): one practice item a panel, beside the trainers.
				...PANELS.map((p): LibraryItem => ({
					kind: 'practice',
					id: `panel:${p.id}`,
					title: p.name,
					summary: p.line,
					href: `/my/learn/panels/${p.id}`,
					jobs: [p.job],
					state: ''
				})),
				...DRILLS.map((d): LibraryItem => ({
					kind: 'practice',
					id: `drill:${d.id}`,
					title: d.title,
					summary: d.skill,
					href: drillHref(d),
					jobs: d.paths.filter(isTrainingJob),
					state: input.passed?.has(d.id) ? 'Passed' : ''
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
		fix: g.slug.split('/')[0] === FIX_SECTION,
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

/** The guide section whose pages are fixes ("Something is wrong"), not lessons. */
const FIX_SECTION = 'troubleshooting';
const LEVEL_ORDER = ['Beginner', 'Intermediate', 'Advanced'];

export type ShelfId = TrainingJob | 'everyone' | 'worship';
/** The teams a shelf can belong to (the "Other teams" split). */
export type ShelfTeam = 'av' | 'creative' | 'worship';
export interface Shelf {
	id: ShelfId;
	label: string;
	/** Another team's shelf: drawn under "Other teams", after the person's own (never hidden). */
	other: boolean;
	/** Courses, easiest first; practice; guides to learn from; guides that fix things. */
	courses: LibraryItem[];
	practice: LibraryItem[];
	learn: LibraryItem[];
	fix: LibraryItem[];
	count: number;
	/** One of the person's own jobs (learning, trained or a step ticked). */
	mine: boolean;
}

/**
 * The shelves an item sits on: one or two jobs put it on those jobs' shelves; none, or three
 * and more (an overview every job reads), put it on "For everyone".
 */
export const shelfJobs = (i: Pick<LibraryItem, 'jobs'>): TrainingJob[] =>
	i.jobs.length > 0 && i.jobs.length < 3 ? [...i.jobs] : [];

/**
 * The Library's shelves: one per job and one for everyone, each split by kind. The person's
 * own jobs come first, then "For everyone", then the other jobs in the usual order. An empty
 * shelf is left out. Pure: the page and the spec share it.
 */
/** The team a shelf belongs to; "For everyone" belongs to none. */
export function shelfTeam(id: ShelfId): ShelfTeam | null {
	if (id === 'everyone') return null;
	if (id === 'worship') return 'worship';
	return id === 'photo' || id === 'video' ? 'creative' : 'av';
}

export function libraryShelves(
	items: readonly LibraryItem[],
	mine: readonly TrainingJob[] = [],
	/**
	 * The person's own teams (on the rota; docs/TEAM-AUDIENCES-PLAN.md slice 5). Given and not
	 * empty: other teams' shelves go last, marked `other`. Left out or empty: no split.
	 */
	myTeams: readonly ShelfTeam[] = []
): Shelf[] {
	const rank = (i: LibraryItem) => {
		const l = LEVEL_ORDER.indexOf(i.level ?? '');
		return l < 0 ? LEVEL_ORDER.length : l;
	};
	const make = (id: ShelfId): Shelf => {
		const on = items.filter((i) => {
			if (id === 'worship') return !!i.worship;
			if (i.worship) return false;
			const js = shelfJobs(i);
			return id === 'everyone' ? js.length === 0 : js.includes(id);
		});
		const courses = on
			.filter((i) => i.kind === 'course')
			.map((i, n) => ({ i, n }))
			.sort((a, b) => rank(a.i) - rank(b.i) || a.n - b.n)
			.map((x) => x.i);
		return {
			id,
			label:
				id === 'everyone'
					? 'For everyone'
					: id === 'worship'
						? 'Worship team'
						: TRAINING_INFO[id].job,
			other: isOther(id),
			courses,
			practice: on.filter((i) => i.kind === 'practice'),
			learn: on.filter((i) => (i.kind === 'guide' && !i.fix) || i.kind === 'churchfront'),
			fix: on.filter((i) => i.kind === 'guide' && i.fix),
			count: on.length,
			mine: id !== 'everyone' && id !== 'worship' && mine.includes(id)
		};
	};
	function isOther(id: ShelfId): boolean {
		const t = shelfTeam(id);
		return myTeams.length > 0 && t !== null && !myTeams.includes(t);
	}
	const order: ShelfId[] = [
		...TRAINING_JOBS.filter((j) => mine.includes(j)),
		'everyone',
		...TRAINING_JOBS.filter((j) => !mine.includes(j)),
		'worship'
	];
	const shelves = order.map(make).filter((s) => s.count > 0);
	// Your own teams first, then the others (order kept inside each part).
	return [...shelves.filter((s) => !s.other), ...shelves.filter((s) => s.other)];
}

/**
 * How the Library draws a filter: shelves to browse (nothing typed, all kinds or courses), the
 * Churchfront words, or a sortable table once you search or pick guides or practice.
 */
export function libraryView(f: {
	kind: LibraryKindFilter;
	q: string;
}): 'shelves' | 'table' | 'churchfront' {
	if (f.kind === 'churchfront') return 'churchfront';
	if (f.q.trim() || f.kind === 'guide' || f.kind === 'practice') return 'table';
	return 'shelves';
}

/** The word for a kind, for the table's Kind column. */
export const kindWord = (k: LibraryKind): string => KIND_WORD[k];
