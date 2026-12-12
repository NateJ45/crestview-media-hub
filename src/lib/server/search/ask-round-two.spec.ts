// Round two of "Ask the hub" (docs/SEARCH.md "Answer first"): streaming that never lets an
// unsourced sentence out, follow-ups retrieved with the asker's own scope and counted, "Did this
// help?" kept as words and counts only, and the offline copy kept for one person only.
// Placeholder content and names throughout; nothing calls a network.
import { beforeEach, describe, expect, it } from 'vitest';
import { askHub, askHubStream, MAX_FOLLOW_UPS, retrieve, type AskEvent } from './ai/ask';
import { fakeProviders } from './ai/fake';
import { parseLine, sentencesFrom, type Answerer, type Passage, type Turn } from './ai/provider';
import { guideGaps, guideSlugOf, recordAskFeedback, repeatedGaps } from './ask-feedback';
import { handleMiss } from './loop';
import { refreshIndex } from './refresh';
import { AS, seedSearch, TODAY } from './seed.testutil';
import { scopeFor } from './viewer';
import { OWNER_KEY, PAGES, type CachesLike } from '../../sw/cache';
import { ANSWERS_KEPT, recentAnswers, saveAnswer, savedAnswer } from '../../sw/answers';

let db: Awaited<ReturnType<typeof seedSearch>>;
beforeEach(async () => {
	db = await seedSearch();
	await refreshIndex(db, { today: TODAY });
});

async function* pieces(text: string, size = 3) {
	for (let i = 0; i < text.length; i += size) yield text.slice(i, i + size);
}

async function events(gen: AsyncGenerator<AskEvent>) {
	const out: AskEvent[] = [];
	for await (const e of gen) out.push(e);
	return out;
}

/** An answerer that streams the given lines, in small pieces, as Claude does. */
const streaming = (text: string, seen?: { passages?: Passage[]; history?: Turn[] }): Answerer => ({
	model: 'x',
	answer: async () => ({ found: false, sentences: [] }),
	stream(_q, passages, history) {
		if (seen) Object.assign(seen, { passages, history });
		return sentencesFrom(pieces(text));
	}
});

describe('streamed sentences', () => {
	it('reads a line only once it is finished, and only with numbers at its end', () => {
		expect(parseLine('Turn the pack on. [1]')).toEqual({ text: 'Turn the pack on.', sources: [1] });
		expect(parseLine('1. Check the cable [2][3]')).toEqual({
			text: 'Check the cable.',
			sources: [2, 3]
		});
		expect(parseLine('Made up from nowhere.')).toBeNull();
		expect(parseLine('NONE')).toBeNull();
		expect(parseLine('[1]')).toBeNull();
	});

	it('never yields a half-written line', async () => {
		const got: string[] = [];
		for await (const s of sentencesFrom(pieces('First step. [1]\nSecond st', 2)))
			if ('text' in s) got.push(s.text);
		// "Second st" has no numbers yet and the stream ended: never shown.
		expect(got).toEqual(['First step.']);
	});

	it('shows no sentence without a real source, at any point in the stream', async () => {
		const scope = await scopeFor(db, AS.volunteer);
		const liar = streaming(
			[
				'Made up from nowhere.',
				'Cites a passage it was never given. [99]',
				'Change the batteries in the pack. [1]',
				'Half sourced. [1][42]',
				'NONE'
			].join('\n')
		);
		const all = await events(askHubStream(db, scope, 'batteries', liar, { perDay: 50 }));
		const sentences = all.filter((e) => e.t === 'sentence');
		expect(sentences.map((s) => s.text)).toEqual([
			'Change the batteries in the pack.',
			'Half sourced.'
		]);
		const { passages } = await retrieve(db, scope, 'batteries');
		const known = new Set(passages.map((p) => p.n));
		for (const s of sentences) {
			expect(s.sources.length).toBeGreaterThan(0);
			expect(s.sources.every((n) => known.has(n))).toBe(true);
			// Each source a sentence uses is described before or with it.
			for (const n of s.sources)
				expect(
					sentences.slice(0, sentences.indexOf(s) + 1).some((x) => x.cite.some((c) => c.n === n))
				).toBe(true);
		}
		const end = all.at(-1);
		expect(end?.t).toBe('end');
		if (end?.t === 'end')
			expect(end.answer.sentences).toEqual(
				sentences.map(({ text, sources }) => ({ text, sources }))
			);
	});

	it('keeps what was already checked when the stream breaks, and says so when nothing was', async () => {
		const scope = await scopeFor(db, AS.volunteer);
		const breaks: Answerer = {
			model: 'x',
			answer: async () => ({ found: false, sentences: [] }),
			async *stream() {
				yield { text: 'Change the batteries.', sources: [1] };
				throw new Error('cut off');
			}
		};
		const kept = await askHub(db, scope, 'batteries', breaks, { perDay: 50 });
		expect(kept.found).toBe(true);
		expect(kept.sentences).toEqual([{ text: 'Change the batteries.', sources: [1] }]);
		const silent: Answerer = {
			model: 'x',
			answer: async () => ({ found: false, sentences: [] }),
			// eslint-disable-next-line require-yield
			async *stream() {
				throw new Error('no reply');
			}
		};
		const none = await askHub(db, scope, 'batteries', silent, { perDay: 50 });
		expect(none).toMatchObject({ found: false, sentences: [] });
		expect(none.message).toContain('did not reply');
	});

	it('streams from the stand-in too, sentence events before the end', async () => {
		const scope = await scopeFor(db, AS.volunteer);
		const all = await events(
			askHubStream(db, scope, 'how do I change the batteries', fakeProviders().answer!, {
				perDay: 50
			})
		);
		expect(all.filter((e) => e.t === 'sentence').length).toBeGreaterThan(0);
		expect(all.at(-1)).toMatchObject({ t: 'end', answer: { found: true } });
		expect(all.filter((e) => e.t === 'end').length).toBe(1);
	});
});

describe('follow-ups', () => {
	const count = () =>
		(db.raw.prepare(`SELECT SUM(n) AS n FROM search_ai_counts`).get() as { n: number | null }).n ??
		0;

	it('carries the earlier turns and retrieves again with the asker’s own scope', async () => {
		const seen: { passages?: Passage[]; history?: Turn[] } = {};
		const scope = await scopeFor(db, AS.volunteer);
		const history = [{ q: 'batteries', a: 'Change the batteries in the pack.' }];
		await askHub(db, scope, 'and after that?', streaming('Then test it. [1]', seen), {
			history,
			perDay: 50
		});
		expect(seen.history).toEqual(history);
		// Every passage is one this volunteer could retrieve themselves.
		const own = [
			...(await retrieve(db, scope, 'and after that?')).passages,
			...(await retrieve(db, scope, 'batteries')).passages
		].map((p) => p.text);
		expect(seen.passages?.length).toBeGreaterThan(0);
		for (const p of seen.passages ?? []) expect(own).toContain(p.text);
		expect(new Set(seen.passages?.map((p) => p.n))).toEqual(
			new Set(seen.passages?.map((_, i) => i + 1))
		);
	});

	it('a follow-up never widens what someone may read', async () => {
		let calls = 0;
		let given: Passage[] | undefined;
		const spy: Answerer = {
			model: 'x',
			answer: async (_q, passages) => {
				calls++;
				given = passages;
				return { found: true, sentences: [{ text: 'Yes.', sources: [1] }] };
			}
		};
		const nobody = await scopeFor(db, AS.nobody);
		const r = await askHub(db, nobody, 'and then?', spy, {
			history: [{ q: 'batteries', a: 'Words the browser says were shown.' }],
			perDay: 50
		});
		// The model may still be asked (a general idea needs no guide), but it is given nothing
		// this person cannot open, and a line that names a passage it was not given is not shown.
		expect(r.found).toBe(false);
		expect(calls).toBe(1);
		expect(given).toEqual([]);
	});

	it('counts each follow-up and stops the thread after six', async () => {
		const scope = await scopeFor(db, AS.volunteer);
		const fake = fakeProviders().answer!;
		expect(MAX_FOLLOW_UPS).toBe(6);
		await askHub(db, scope, 'batteries', fake, { perDay: 50 });
		const thread = [{ q: 'batteries', a: 'Change them.' }];
		while (thread.length < MAX_FOLLOW_UPS) {
			await askHub(db, scope, 'which batteries', fake, { perDay: 50, history: [...thread] });
			thread.push({ q: 'which batteries', a: 'AA ones.' });
		}
		// The question plus a follow-up for every turn but the last one asked so far.
		expect(count()).toBe(MAX_FOLLOW_UPS);
		await askHub(db, scope, 'where are the batteries', fake, { perDay: 50, history: thread });
		expect(count()).toBe(MAX_FOLLOW_UPS + 1);
		const over = await askHub(db, scope, 'batteries again', fake, {
			perDay: 50,
			history: [...thread, { q: 'where are the batteries', a: 'In the box.' }]
		});
		expect(over.found).toBe(false);
		expect(over.message).toContain('new search');
		expect(count()).toBe(MAX_FOLLOW_UPS + 1);
	});
});

describe('did this help', () => {
	const all = () => db.raw.prepare(`SELECT * FROM ask_feedback`).all() as Record<string, unknown>[];

	it('keeps words and counts only, never a name or anything about who asked', async () => {
		// "Casey" stands in for a Roster name (seedSearch puts it on the Roster).
		await recordAskFeedback(db, { q: 'organ blower Casey', vote: 'down' }, TODAY, 'p0');
		const rows = all();
		expect(rows.length).toBe(1);
		expect(JSON.stringify(rows)).not.toMatch(/casey/i);
		expect(Object.keys(rows[0]).sort()).toEqual(
			['day', 'devices', 'guide', 'helped', 'told', 'unanswered', 'unhelpful', 'words'].sort()
		);
		const cols = (
			db.raw.prepare(`PRAGMA table_info(ask_feedback)`).all() as { name: string }[]
		).map((c) => c.name);
		for (const bad of ['user', 'person', 'rota', 'email', 'who', 'ip', 'session'])
			expect(cols.some((c) => c.includes(bad))).toBe(false);
	});

	it('refuses unknown votes, empty words and guides that do not exist', async () => {
		expect(await recordAskFeedback(db, { q: 'batteries', vote: 'maybe' }, TODAY)).toBe(false);
		expect(await recordAskFeedback(db, { q: 'Casey', vote: 'down' }, TODAY)).toBe(false);
		await recordAskFeedback(
			db,
			{ q: 'batteries', vote: 'down', guide: '/wiki/no-such-guide' },
			TODAY
		);
		expect(all()[0].guide).toBe('');
		expect(guideSlugOf('https://elsewhere.example/wiki/x')).toBe('');
		expect(guideSlugOf('/wiki/sound/mics#step-2')).toBe('sound/mics');
	});

	it('lists gaps, puts one on "Needs you" at three devices, and a yes never counts a device', async () => {
		for (let i = 0; i < 3; i++)
			await recordAskFeedback(db, { q: 'hearing loop', vote: 'none' }, TODAY, `p${i}`);
		for (let i = 0; i < 5; i++)
			await recordAskFeedback(db, { q: 'batteries', vote: 'up' }, TODAY, `p${i}`);
		await recordAskFeedback(db, { q: 'stage lights', vote: 'tell' }, TODAY, 'p0');
		const gaps = await guideGaps(db, TODAY);
		expect(gaps.map((g) => g.words)).toEqual(['hearing loop', 'stage lights']);
		expect(gaps[0]).toMatchObject({ unanswered: 3, devices: 3, guide: null });
		expect((await repeatedGaps(db, TODAY)).map((g) => g.words)).toEqual(['hearing loop']);
		await handleMiss(db, { norm: gaps[0].norm, how: 'guide', by: 'Sam' });
		expect((await guideGaps(db, TODAY)).map((g) => g.words)).toEqual(['stage lights']);
	});
});

describe('answers kept for offline', () => {
	const ORIGIN = 'https://hub.example';
	function fakeCaches() {
		const store = new Map<string, Map<string, string>>();
		const caches: CachesLike = {
			async open(name) {
				const entries = store.get(name) ?? new Map<string, string>();
				store.set(name, entries);
				const key = (k: string | Request) => (typeof k === 'string' ? k : k.url);
				return {
					async match(k) {
						const hit = entries.get(key(k));
						return hit === undefined ? undefined : new Response(hit);
					},
					async put(k, res) {
						entries.set(key(k), await res.text());
					}
				};
			},
			async delete(name) {
				return store.delete(name);
			}
		};
		return caches;
	}
	const answer = {
		found: true,
		sentences: [{ text: 'Change the batteries.', sources: [1] }],
		sources: [{ n: 1, title: 'Radio mics', href: '/wiki/mics' }],
		helpCard: false
	};
	const owner = async (c: CachesLike, who: string) =>
		(await c.open(PAGES)).put(ORIGIN + OWNER_KEY, new Response(who));

	it('keeps one person’s answers only, never on a shared computer, and goes with sign out', async () => {
		const c = fakeCaches();
		const save = (who: string | null, keep = true, q = 'batteries') =>
			saveAnswer(c, ORIGIN, { who, keep, q, answer });
		// The saved pages do not belong to anyone yet: nothing is kept.
		expect(await save('mark-sam')).toBe(false);
		await owner(c, 'mark-sam');
		expect(await save('mark-pat')).toBe(false);
		expect(await save('mark-sam', false)).toBe(false);
		expect(await save(null)).toBe(false);
		expect(await save('mark-sam')).toBe(true);
		expect((await savedAnswer(c, ORIGIN, 'Batteries'))?.answer).toEqual(answer);
		// Signing in or out empties the saved pages (sw/cache.ts), answers with them.
		await c.delete(PAGES);
		expect(await savedAnswer(c, ORIGIN, 'batteries')).toBeNull();
	});

	it('keeps only the latest few and never a "no answer"', async () => {
		const c = fakeCaches();
		await owner(c, 'mark-sam');
		expect(
			await saveAnswer(c, ORIGIN, {
				who: 'mark-sam',
				keep: true,
				q: 'nothing',
				answer: { ...answer, found: false }
			})
		).toBe(false);
		for (let i = 0; i < ANSWERS_KEPT + 3; i++)
			await saveAnswer(c, ORIGIN, { who: 'mark-sam', keep: true, q: `question ${i}`, answer });
		expect(await savedAnswer(c, ORIGIN, 'question 0')).toBeNull();
		expect(await savedAnswer(c, ORIGIN, `question ${ANSWERS_KEPT + 2}`)).not.toBeNull();
	});

	it('lists recent answers as the question and the day only, newest first', async () => {
		const c = fakeCaches();
		// Nobody's saved pages: nothing to list.
		expect(await recentAnswers(c, ORIGIN)).toEqual([]);
		await owner(c, 'mark-sam');
		for (let i = 0; i < 5; i++)
			await saveAnswer(
				c,
				ORIGIN,
				{ who: 'mark-sam', keep: true, q: `question ${i}`, answer },
				new Date(Date.UTC(2026, 10, 1 + i))
			);
		const got = await recentAnswers(c, ORIGIN, 3);
		expect(got.map((g) => g.q)).toEqual(['question 4', 'question 3', 'question 2']);
		// Never the answer's words or its sources.
		for (const g of got) expect(Object.keys(g).sort()).toEqual(['at', 'q']);
		// Signing in or out empties the saved pages, the list with them.
		await c.delete(PAGES);
		expect(await recentAnswers(c, ORIGIN)).toEqual([]);
	});
});
