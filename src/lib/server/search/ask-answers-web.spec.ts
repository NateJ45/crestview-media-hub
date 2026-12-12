// The search answer in three kinds of source (docs/SEARCH.md "Answer first"): guide passages,
// web pages the API itself cited, and general knowledge with its mark. Placeholder content only;
// nothing here calls a network (the Claude stream test answers its own request).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { askHubStream, checkSentence, cleanFollow, type AskEvent } from './ai/ask';
import { claudeAnswerer, piecesOf } from './ai/claude';
import { fakeProviders } from './ai/fake';
import {
	parseAnswerLine,
	sentencesFrom,
	type AnswerItem,
	type Answerer,
	type Passage,
	type Piece,
	type WebSource
} from './ai/provider';
import { refreshIndex } from './refresh';
import { AS, seedSearch, TODAY } from './seed.testutil';
import { scopeFor } from './viewer';
import { blocksOf, inlineParts } from '../../search/answer-text';

let db: Awaited<ReturnType<typeof seedSearch>>;
beforeEach(async () => {
	db = await seedSearch();
	await refreshIndex(db, { today: TODAY });
});

const PAGE: WebSource = { url: 'https://example.com/a', title: 'Page A', site: 'example.com' };

/** Pieces: a string is text, an object is the citations ending a text block. */
async function* feed(...pieces: Piece[]) {
	for (const p of pieces) yield p;
}

async function all(gen: AsyncIterable<AnswerItem>) {
	const out: AnswerItem[] = [];
	for await (const i of gen) out.push(i);
	return out;
}

async function events(gen: AsyncGenerator<AskEvent>) {
	const out: AskEvent[] = [];
	for await (const e of gen) out.push(e);
	return out;
}

const answering = (pieces: Piece[], seen?: { web?: boolean; passages?: Passage[] }): Answerer => ({
	model: 'x',
	answer: async () => ({ found: false, sentences: [] }),
	stream(_q, passages, _h, opts) {
		if (seen) Object.assign(seen, { web: opts?.web, passages });
		return sentencesFrom(feed(...pieces), { web: opts?.web });
	}
});

describe('reading a line of the answer', () => {
	it('reads headings, bullets, steps and bold, each with its mark', () => {
		expect(parseAnswerLine('## Key terms')).toMatchObject({ kind: 'h', text: 'Key terms' });
		expect(parseAnswerLine('**Key terms**')).toMatchObject({ kind: 'h', text: 'Key terms' });
		expect(parseAnswerLine('- **Attack**: how fast it reacts [general]')).toEqual({
			kind: 'li',
			text: '**Attack**: how fast it reacts.',
			sources: [],
			web: false,
			general: true
		});
		expect(parseAnswerLine('2. Press the red button [1][3]')).toMatchObject({
			kind: 'ol',
			sources: [1, 3]
		});
		expect(parseAnswerLine('Compression evens out loud and quiet. [web][2]')).toMatchObject({
			kind: 'p',
			web: true,
			sources: [2]
		});
	});

	it('reads suggested follow-ups, and drops a line with no mark, a blank and NONE', () => {
		expect(parseAnswerLine('Follow-up: What does release mean?')).toEqual({
			follow: 'What does release mean?'
		});
		expect(parseAnswerLine('Made up from nowhere.')).toBeNull();
		expect(parseAnswerLine('- A bullet with no mark')).toBeNull();
		expect(parseAnswerLine('')).toBeNull();
		expect(parseAnswerLine('NONE')).toBeNull();
		expect(parseAnswerLine('[web]')).toBeNull();
	});
});

describe('streaming the answer', () => {
	it('strips the suggested follow-ups from the lines and sends them last, once', async () => {
		const out = await all(
			sentencesFrom(
				feed(
					'The pack runs on AA. [1]\nFollow-up: Where are the spares?\n',
					'Follow-up: How often?\nFollow-up: Who changes them?\nFollow-up: A fourth\n'
				)
			)
		);
		expect(out.at(-1)).toEqual({
			follow: ['Where are the spares?', 'How often?', 'Who changes them?', 'A fourth']
		});
		expect(out.filter((i) => 'text' in i)).toEqual([
			{ text: 'The pack runs on AA.', sources: [1] }
		]);
		expect(
			cleanFollow(
				['Where are the spares?', 'How often?', 'Who?', 'A fourth', 'Where are the spares?'],
				'x'
			)
		).toHaveLength(3);
	});

	it('ties a web line to the pages of its own text block, which arrive after its words', async () => {
		const out = await all(
			sentencesFrom(
				feed(
					'Change the pack. [1]\n',
					{ cites: [] },
					'- **Ratio**: how hard it squeezes. [web]\n',
					{ cites: [PAGE] },
					'- Another hub line. [2]\n',
					{ cites: [] }
				)
			)
		);
		expect(out).toEqual([
			{ text: 'Change the pack.', sources: [1] },
			{ text: '**Ratio**: how hard it squeezes.', sources: [], kind: 'li', web: [PAGE] },
			{ text: 'Another hub line.', sources: [2], kind: 'li' }
		]);
	});

	it('lets a hub line out at once, but holds a web line until its block ends', async () => {
		const gen = sentencesFrom(feed('Hub line. [1]\n', 'Web line. [web]\n', { cites: [PAGE] }));
		const first = await gen.next();
		expect(first.value).toEqual({ text: 'Hub line.', sources: [1] });
		expect((await gen.next()).value).toMatchObject({ text: 'Web line.', web: [PAGE] });
	});

	it('never shows a line with no mark, even when the web was used for another line', async () => {
		const out = await all(
			sentencesFrom(feed('Made up from nowhere.\n', 'Web line. [web]\n', { cites: [PAGE] }))
		);
		expect(out.map((i) => ('text' in i ? i.text : ''))).toEqual(['Web line.']);
	});

	it('maps the API stream: text deltas, citations on their own block, refusal as a failure', async () => {
		async function* raw(...events: unknown[]) {
			for (const e of events) yield e as never;
		}
		const cite = { type: 'web_search_result_location', url: PAGE.url, title: PAGE.title };
		const pieces: Piece[] = [];
		for await (const p of piecesOf(
			raw(
				{ type: 'content_block_start', index: 0, content_block: { type: 'server_tool_use' } },
				{ type: 'content_block_stop', index: 0 },
				{ type: 'content_block_start', index: 1, content_block: { type: 'text' } },
				{
					type: 'content_block_delta',
					index: 1,
					delta: { type: 'text_delta', text: 'Ratio. [web]' }
				},
				{
					type: 'content_block_delta',
					index: 1,
					delta: { type: 'citations_delta', citation: cite }
				},
				{ type: 'content_block_stop', index: 1 }
			)
		))
			pieces.push(p);
		expect(pieces).toEqual(['Ratio. [web]', { cites: [PAGE] }]);
		await expect(
			(async () => {
				for await (const p of piecesOf(
					raw({ type: 'message_delta', delta: { stop_reason: 'refusal' } })
				))
					void p;
			})()
		).rejects.toThrow('refused');
	});
});

describe('what is shown', () => {
	it('keeps a web-cited line and a general line, numbers the pages, and sends them with the end', async () => {
		const scope = await scopeFor(db, AS.volunteer);
		const seen: { web?: boolean } = {};
		const all = await events(
			askHubStream(
				db,
				scope,
				'what does attack mean',
				answering(
					[
						'A compressor reacts to loud sound. [general]\n',
						'## Terms\n',
						'- **Attack**: how fast it reacts. [web]\n',
						{ cites: [PAGE] },
						'- **Release**: how fast it lets go. [web]\n',
						{
							cites: [
								PAGE,
								{ ...PAGE, url: 'https://example.org/b', title: 'B', site: 'example.org' }
							]
						},
						'Follow-up: What is ratio?\n'
					],
					seen
				),
				{ perDay: 50, web: true }
			)
		);
		expect(seen.web).toBe(true);
		const lines = all.filter((e) => e.t === 'sentence');
		expect(lines.map((l) => l.text)).toEqual([
			'A compressor reacts to loud sound.',
			'Terms',
			'**Attack**: how fast it reacts.',
			'**Release**: how fast it lets go.'
		]);
		expect(lines[0]).toMatchObject({ general: true, sources: [] });
		expect(lines[1]).toMatchObject({ kind: 'h' });
		expect(lines[2]).toMatchObject({ web: [1], webCite: [{ n: 1, site: 'example.com' }] });
		// The second page is new with the second web line; the first is not repeated.
		expect(lines[3]).toMatchObject({ web: [1, 2], webCite: [{ n: 2, site: 'example.org' }] });
		expect(all.find((e) => e.t === 'follow')).toEqual({
			t: 'follow',
			questions: ['What is ratio?']
		});
		const end = all.at(-1);
		expect(end).toMatchObject({
			t: 'end',
			answer: { found: true, outside: true, follow: ['What is ratio?'] }
		});
		if (end?.t === 'end') expect(end.answer.web?.map((w) => w.n)).toEqual([1, 2]);
	});

	it('still drops a line that claims a guide passage this asker was not given', () => {
		const known = new Set([1, 2]);
		expect(checkSentence({ text: 'Made up.', sources: [99] }, known)).toBeNull();
		expect(checkSentence({ text: 'Made up.', sources: [99], web: [PAGE] }, known)).toBeNull();
		expect(checkSentence({ text: 'Made up.', sources: [99], general: true }, known)).toBeNull();
		expect(checkSentence({ text: 'Half real.', sources: [1, 99] }, known)).toMatchObject({
			sources: [1]
		});
		expect(checkSentence({ text: 'Nothing behind it.', sources: [] }, known)).toBeNull();
		expect(
			checkSentence({ text: 'General idea.', sources: [], general: true }, known)
		).toMatchObject({
			general: true
		});
		expect(checkSentence({ text: 'Key terms', sources: [], kind: 'h' }, known)).toMatchObject({
			kind: 'h'
		});
		// Only a real web address counts.
		expect(
			checkSentence(
				{ text: 'x', sources: [], web: [{ ...PAGE, url: 'javascript:alert(1)' }] },
				known
			)
		).toBeNull();
	});

	it('is not flagged as outside when a guide is behind it, and not found when only headings', async () => {
		const scope = await scopeFor(db, AS.volunteer);
		const guided = await events(
			askHubStream(db, scope, 'batteries', fakeProviders().answer!, { perDay: 50, web: true })
		);
		const end = guided.at(-1);
		expect(end).toMatchObject({ t: 'end', answer: { found: true } });
		if (end?.t === 'end') {
			expect(end.answer.outside).toBeUndefined();
			// The stand-in writes a structured answer with a web source and a general line.
			expect(end.answer.web?.[0]).toMatchObject({ site: 'example.com' });
			expect(end.answer.sentences.some((l) => l.general)).toBe(true);
			expect(end.answer.sentences.some((l) => l.kind === 'h')).toBe(true);
			expect(end.answer.follow?.length).toBeGreaterThan(1);
		}
		const headingsOnly = await events(
			askHubStream(db, scope, 'batteries', answering(['## Just a heading\n']), { perDay: 50 })
		);
		expect(headingsOnly.at(-1)).toMatchObject({ t: 'end', answer: { found: false } });
	});

	it('leaves the web tool out when the switch is off (the default for a caller)', async () => {
		const scope = await scopeFor(db, AS.volunteer);
		const seen: { web?: boolean } = {};
		await events(
			askHubStream(db, scope, 'batteries', answering(['Yes. [1]\n'], seen), { perDay: 50 })
		);
		expect(seen.web).toBe(false);
		const off = await events(
			askHubStream(db, scope, 'batteries', fakeProviders().answer!, { perDay: 50, web: false })
		);
		const end = off.at(-1);
		if (end?.t === 'end') expect(end.answer.web).toBeUndefined();
	});
});

describe('the stream request to Claude (answered here, never sent)', () => {
	afterEach(() => vi.unstubAllGlobals());

	function sse(events: { type: string; [k: string]: unknown }[]) {
		return events.map((e) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join('');
	}

	it('sends the web tool on, streams the lines, and ties the page to its own line', async () => {
		const sent: Record<string, unknown>[] = [];
		vi.stubGlobal('fetch', async (_url: unknown, init: { body: string }) => {
			sent.push(JSON.parse(init.body));
			const cite = {
				type: 'web_search_result_location',
				url: PAGE.url,
				title: PAGE.title,
				cited_text: 'x',
				encrypted_index: 'e'
			};
			return new Response(
				sse([
					{
						type: 'message_start',
						message: {
							id: 'm',
							type: 'message',
							role: 'assistant',
							model: 'claude-sonnet-5-5',
							content: [],
							stop_reason: null,
							usage: { input_tokens: 1, output_tokens: 1 }
						}
					},
					{ type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } },
					{
						type: 'content_block_delta',
						index: 0,
						delta: {
							type: 'text_delta',
							text: 'Short answer. [general]\n- **Attack**: speed. [web]\n'
						}
					},
					{
						type: 'content_block_delta',
						index: 0,
						delta: { type: 'citations_delta', citation: cite }
					},
					{ type: 'content_block_stop', index: 0 },
					{
						type: 'message_delta',
						delta: { stop_reason: 'end_turn', stop_sequence: null },
						usage: { output_tokens: 2 }
					},
					{ type: 'message_stop' }
				]),
				{ headers: { 'content-type': 'text/event-stream' } }
			);
		});
		const items = await all(
			claudeAnswerer('test-key').stream!('what does attack mean', [], [], { web: true })
		);
		expect(sent[0]).toMatchObject({
			model: 'claude-sonnet-5-5',
			stream: true,
			tools: [{ type: 'web_search_20260318', name: 'web_search', max_uses: 3 }]
		});
		expect(items).toEqual([
			{ text: 'Short answer.', sources: [], general: true },
			{ text: '**Attack**: speed.', sources: [], kind: 'li', web: [PAGE] }
		]);
	});
});

describe('drawing the words (no HTML is ever made)', () => {
	it('splits bold out and drops an unmatched mark', () => {
		expect(inlineParts('**Attack**: how fast.')).toEqual([
			{ text: 'Attack', bold: true },
			{ text: ': how fast.', bold: false }
		]);
		expect(inlineParts('A **half open')).toEqual([
			{ text: 'A ', bold: false },
			{ text: 'half open', bold: false }
		]);
		expect(inlineParts('<b>no</b> html')).toEqual([{ text: '<b>no</b> html', bold: false }]);
	});

	it('groups a run of bullets into one list and steps into another', () => {
		const lines = [
			{ text: 'Direct.', sources: [1] },
			{ text: 'Terms', sources: [], kind: 'h' as const },
			{ text: 'a', sources: [], kind: 'li' as const },
			{ text: 'b', sources: [], kind: 'li' as const },
			{ text: 'one', sources: [1], kind: 'ol' as const },
			{ text: 'two', sources: [1], kind: 'ol' as const }
		];
		expect(blocksOf(lines).map((b) => [b.type, b.lines.length])).toEqual([
			['p', 1],
			['h', 1],
			['ul', 2],
			['ol', 2]
		]);
	});
});
