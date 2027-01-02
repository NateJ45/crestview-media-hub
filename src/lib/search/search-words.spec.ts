// The pure pieces: words and symptoms, the match string, snippets, the question parser, the
// ranking weights and how the two lists merge.
import { describe, expect, it } from 'vitest';
import { parseIntent } from './intents';
import { contentWords, matchFor, normalise, slotsFor, snippet, symptomIn } from './text';
import { viewGroups } from './view';
import {
	score,
	WEIGHTS,
	type RankContext,
	type RankRow,
	type Signals
} from '../server/search/weights';
import type { Hit } from './kinds';

const groups = [
	{ words: ['board', 'desk', 'mixer', 'sound desk'], room: '', job: 'sound' },
	{ words: ['stream', 'live stream', 'broadcast'], room: '', job: 'stream' }
];

describe('words', () => {
	it('drops filler but keeps the words of a symptom', () => {
		expect(contentWords('how do I turn on the desk')).toEqual(['turn', 'desk']);
		expect(contentWords('no sound')).toEqual(['no', 'sound']);
		expect(contentWords('the')).toEqual(['the']);
	});

	it('groups the same question however it is put', () => {
		expect(normalise('batteries for the mics')).toBe(normalise('mic battery'));
		expect(normalise('stream stopped')).toBe(normalise('the streams stopping'));
	});

	it.each([
		'no sound',
		'screen black',
		'the slides are frozen',
		"we can't hear",
		'buzzing',
		'there is an echo',
		'the speakers are making a horrible noise'
	])('hears something wrong in "%s"', (q) => expect(symptomIn(q)).not.toBeNull());

	it('does not hear a problem in an ordinary search', () => {
		for (const q of ['batteries', 'checklist', 'screen resolution'])
			expect(symptomIn(q)).toBeNull();
	});

	it('expands a word and a phrase to the others in its group', () => {
		const [desk] = slotsFor('mixer', groups);
		expect(desk.alts.map((a) => a.term)).toEqual(['mixer', 'board', 'desk', 'sound desk']);
		expect(slotsFor('live stream title', groups).map((s) => s.typed)).toEqual([
			'live stream',
			'title'
		]);
	});

	it('builds a match string from quoted words only', () => {
		const m = matchFor(slotsFor('desk" OR * NEAR(', []));
		expect(m).not.toContain('*)(');
		expect(m.replace(/"[^"]*"|\*| AND | OR |[()\s]/g, '')).toBe('');
	});

	it('marks the hit words by offset and cuts around them', () => {
		const long = `${'Filler words here. '.repeat(20)}Put fresh batteries in every pack.`;
		const s = snippet(long, new Set(['battery', 'batteries']));
		expect(s.marks.length).toBe(1);
		expect(s.text.slice(...s.marks[0])).toBe('batteries');
		expect(s.text.startsWith('…')).toBe(true);
	});
});

describe('questions', () => {
	const today = '2026-11-21';
	it.each([
		['my next sunday', { intent: 'next-sunday' }],
		['When am I next on?', { intent: 'next-sunday' }],
		["who's on sound dec 6", { intent: 'who-on', job: 'Sound', date: '2026-12-06' }],
		['who is doing slides this sunday', { intent: 'who-on', job: 'ProPresenter' }],
		['who is on the desk', { intent: 'who-on', job: 'Sound' }],
		['when is the next meeting', { intent: 'next-meeting' }],
		['what am I trained on', { intent: 'my-training' }],
		['open faults', { intent: 'open-faults' }]
	])('understands "%s"', (q, want) => {
		expect(
			parseIntent(q, today, groups.concat({ words: ['sound', 'desk'], room: '', job: '' }))
		).toMatchObject(want);
	});

	it('leaves everything else to the search', () => {
		for (const q of [
			'training',
			'who is the pastor',
			'faults in the wiring',
			'meeting notes',
			'no sound'
		])
			expect(parseIntent(q, today), q).toBeNull();
	});
});

describe('ranking weights', () => {
	const row: RankRow = { kind: 'guide', jobs: [], room: '', status: '', date: '' };
	const signals: Signals = {
		relevance: 1,
		titleAll: false,
		headingAll: false,
		allWords: false,
		via: 'typed',
		helpful: 0,
		pinned: false
	};
	const ctx: RankContext = {
		today: '2026-11-21',
		jobs: ['sound'],
		nextJobs: ['sound'],
		nextRooms: ['Main Sanctuary'],
		symptom: false
	};
	const of = (r: Partial<RankRow> = {}, s: Partial<Signals> = {}, c: Partial<RankContext> = {}) =>
		score({ ...row, ...r }, { ...signals, ...s }, { ...ctx, ...c }).score;

	it('boosts the viewer’s job and next room', () => {
		expect(of({ jobs: ['sound'] })).toBe(of() + WEIGHTS.myJob + WEIGHTS.nextJob);
		expect(of({ room: 'Main Sanctuary' })).toBe(of() + WEIGHTS.nextRoom);
	});

	it('puts current above superseded above historical', () => {
		expect(of({ status: 'current' })).toBeGreaterThan(of());
		expect(of({ status: 'superseded' })).toBeGreaterThan(of({ status: 'historical' }));
	});

	it('counts recency for news and meetings only, and caps the helpful count', () => {
		expect(of({ kind: 'news', date: '2026-11-20' })).toBeGreaterThan(
			of({ kind: 'news', date: '2026-09-01' })
		);
		expect(of({ date: '2026-11-20' })).toBe(of());
		expect(of({}, { helpful: 100 })).toBe(of() + WEIGHTS.helpfulMax);
	});

	it('lifts a help card over a better text match when something is wrong', () => {
		const help = of({ kind: 'help' }, { relevance: 0.3 }, { symptom: true });
		const guide = of({}, { relevance: 1, titleAll: true }, { symptom: false });
		expect(help).toBeGreaterThan(of({ kind: 'help' }, { relevance: 0.3 }));
		expect(help + 40).toBeGreaterThan(guide);
	});

	it('keeps a card about the stream behind the room, until the stream is what they mean', () => {
		const card = (jobs: string[], c: Partial<RankContext> = {}) =>
			of({ kind: 'help', jobs }, {}, { symptom: true, jobs: [], nextJobs: ['pro'], ...c });
		expect(card(['stream'])).toBe(card(['sound']) + WEIGHTS.streamUnsaid);
		expect(card(['stream'], { stream: true })).toBe(card(['sound'], { stream: true }));
		const streamer = { nextJobs: ['stream'] };
		expect(card(['stream'], streamer)).toBe(card(['sound'], streamer) + WEIGHTS.nextJob);
	});

	it('says why', () => {
		const why = score(row, { ...signals, pinned: true }, ctx).why.map((w) => w.reason);
		expect(why).toContain('pinned by a leader');
	});
});

describe('merging the two lists', () => {
	const hit = (over: Partial<Hit>): Hit => ({
		uid: 'u',
		ref: 'r',
		kind: 'guide',
		title: 'Desk basics',
		heading: '',
		href: '/wiki/desk',
		snippet: { text: '', marks: [] },
		titleMarks: [],
		room: '',
		jobs: [],
		status: '',
		date: '',
		page: null,
		note: '',
		score: 1,
		...over
	});
	const local = [
		{
			kind: 'action' as const,
			hits: [
				{
					kind: 'action' as const,
					key: 'action:calendar',
					href: '/my/calendar',
					title: 'Subscribe to my calendar',
					text: '',
					snippet: '',
					marks: [] as [number, number][],
					score: 1
				}
			]
		}
	];

	it('shows the saved list alone when there is no server answer', () => {
		expect(viewGroups(null, local, 'calendar').map((g) => g.kind)).toEqual(['action']);
	});

	it('puts a named action first, but never above something wrong', () => {
		const server = [{ kind: 'guide' as const, hits: [hit({})], count: 1 }];
		expect(viewGroups(server, local, 'calendar').map((g) => g.kind)).toEqual(['action', 'guide']);
		expect(viewGroups(server, local, 'desk').map((g) => g.kind)).toEqual(['guide', 'action']);
		const wrong = [{ kind: 'wrong' as const, hits: [hit({ kind: 'help' })], count: 1 }];
		expect(viewGroups(wrong, local, 'calendar')[0].kind).toBe('wrong');
	});
});
