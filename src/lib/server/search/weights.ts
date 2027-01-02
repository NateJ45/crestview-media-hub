// Every ranking weight, in one place (docs/SEARCH.md "Ranking", weights.spec.ts). Text
// relevance comes first (up to TEXT points); the boosts below move rows of similar relevance.
import type { UnitKind, UnitStatus } from '#lib/search/kinds.js';

export const WEIGHTS = {
	/** The best full-text match scores this; others in proportion. */
	text: 100,
	/** Column weights for bm25: title, heading, body, keywords. */
	columns: [8, 5, 1, 6] as const,
	titleAll: 25,
	headingAll: 10,
	allWords: 15,
	myJob: 10,
	nextJob: 6,
	nextRoom: 8,
	current: 5,
	superseded: -30,
	historical: -45,
	/** News and meetings: this much when it is for today, fading to 0 over `recencyDays`. */
	recency: 15,
	recencyDays: 60,
	/** Per net "yes, this helped", up to helpfulMax either way. */
	helpful: 1.5,
	helpfulMax: 8,
	/** Somebody has a problem: help cards jump the queue. */
	symptomHelp: 60,
	symptomFix: 35,
	/** "No sound" said on its own means the room: a card about the stream waits behind the same words
	 *  for the room, unless the query says the stream or the person is on it next. */
	streamUnsaid: -25,
	/** The query names this kind ("lapel mics checklist"): see NAMED_KINDS. */
	namedKind: 12,
	/** Matched only through a corrected spelling or another word for it. */
	typo: -10,
	synonym: -4,
	/** Meaning-based search (off by default): times the similarity, 0 to 1. */
	meaning: 60,
	/** A coordinator pinned this to these words. */
	pinned: 300,
	kind: {
		help: 8,
		fix: 7,
		guide: 6,
		checklist: 5,
		action: 4,
		lesson: 3,
		document: 2,
		gear: 2,
		'gear-map': 2,
		screen: 2,
		course: 1,
		path: 0,
		news: 0,
		meeting: 0,
		person: 0,
		shoot: -1,
		event: -1,
		sunday: -2,
		fault: -4,
		video: -4,
		term: -60,
		page: -12,
		// Team chat messages (step 4): found when asked for, never above a guide or card.
		chat: -3
	} satisfies Record<UnitKind, number>
};

export interface RankRow {
	kind: UnitKind;
	jobs: string[];
	room: string;
	status: UnitStatus;
	date: string;
}

export interface RankContext {
	today: string;
	jobs: string[];
	nextJobs: string[];
	nextRooms: string[];
	symptom: boolean;
	/** The query says it is about the stream ("no sound online"). */
	stream?: boolean;
	/** Kinds the query names by word, such as "checklist" or "course". */
	named?: readonly UnitKind[];
}

export interface Signals {
	/** 0 to 1: this row's bm25 against the best. */
	relevance: number;
	titleAll: boolean;
	headingAll: boolean;
	allWords: boolean;
	via: 'typed' | 'synonym' | 'typo';
	/** Net yes minus no on the guide. */
	helpful: number;
	pinned: boolean;
	/** Similarity in meaning, 0 when that search is off. */
	meaning?: number;
}

export interface Scored {
	score: number;
	why: { reason: string; points: number }[];
}

const dayDiff = (a: string, b: string) =>
	Math.abs(Date.parse(`${a}T12:00:00Z`) - Date.parse(`${b}T12:00:00Z`)) / 86_400_000;

export function score(row: RankRow, s: Signals, c: RankContext): Scored {
	const why: Scored['why'] = [];
	const add = (reason: string, points: number) => {
		if (points) why.push({ reason, points: Math.round(points * 10) / 10 });
	};
	add('words match', s.relevance * WEIGHTS.text);
	if (s.titleAll) add('in the title', WEIGHTS.titleAll);
	else if (s.headingAll) add('in the heading', WEIGHTS.headingAll);
	if (s.allWords) add('every word', WEIGHTS.allWords);
	add(`kind: ${row.kind}`, WEIGHTS.kind[row.kind]);
	if (row.jobs.some((j) => c.jobs.includes(j))) add('your job', WEIGHTS.myJob);
	if (row.jobs.some((j) => c.nextJobs.includes(j))) add('your next job', WEIGHTS.nextJob);
	if (row.room && c.nextRooms.includes(row.room)) add('the room you serve next', WEIGHTS.nextRoom);
	if (row.status === 'current') add('current', WEIGHTS.current);
	if (row.status === 'superseded') add('superseded', WEIGHTS.superseded);
	if (row.status === 'historical') add('historical', WEIGHTS.historical);
	if ((row.kind === 'news' || row.kind === 'meeting') && row.date) {
		const left = 1 - dayDiff(row.date, c.today) / WEIGHTS.recencyDays;
		add('recent', Math.max(0, left) * WEIGHTS.recency);
	}
	add(
		'people found it helpful',
		Math.max(-WEIGHTS.helpfulMax, Math.min(WEIGHTS.helpfulMax, s.helpful * WEIGHTS.helpful))
	);
	if (c.symptom && row.kind === 'help') add('something is wrong', WEIGHTS.symptomHelp);
	if (c.symptom && row.kind === 'help' && row.jobs.includes('stream'))
		if (!c.stream && !c.nextJobs.includes('stream'))
			add('about the stream, which was not asked', WEIGHTS.streamUnsaid);
	if (c.named?.includes(row.kind)) add('the kind you asked for', WEIGHTS.namedKind);
	if (c.symptom && row.kind === 'fix') add('something is wrong', WEIGHTS.symptomFix);
	if (s.via === 'typo') add('spelling corrected', WEIGHTS.typo);
	if (s.via === 'synonym') add('another word for it', WEIGHTS.synonym);
	add('close in meaning', (s.meaning ?? 0) * WEIGHTS.meaning);
	if (s.pinned) add('pinned by a leader', WEIGHTS.pinned);
	return { score: why.reduce((n, w) => n + w.points, 0), why };
}

/** Words that name a kind of thing. A query holding one leans toward that kind. */
export const NAMED_KINDS: Record<string, UnitKind> = {
	checklist: 'checklist',
	checklists: 'checklist',
	guide: 'guide',
	guides: 'guide',
	course: 'course',
	courses: 'course',
	lesson: 'lesson',
	lessons: 'lesson',
	glossary: 'term',
	meaning: 'term'
};

export const namedKinds = (words: readonly string[]): UnitKind[] => [
	...new Set(words.map((x) => NAMED_KINDS[x.toLowerCase()]).filter((k): k is UnitKind => !!k))
];
