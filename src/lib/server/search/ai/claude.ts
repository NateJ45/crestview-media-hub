// Claude through the official SDK, for "Ask the hub" (Sonnet 5.5, with web search) and for
// reading pictures (Haiku 5.5). Loaded only when ANTHROPIC_API_KEY exists and an admin has
// switched the feature on.
import Anthropic from '@anthropic-ai/sdk';
import {
	askBlock,
	rulesFor,
	sentencesFrom,
	webSource,
	type AnswerItem,
	type Answerer,
	type AnswerOptions,
	type Drafted,
	type DraftSentence,
	type Passage,
	type Piece,
	type Reader,
	type Turn,
	type WebSource
} from './provider.js';

/** Reads pictures: quick and cheap. */
export const CLAUDE_MODEL = 'claude-haiku-5-5';
/** Writes search answers: better at explaining, and at following "only from these passages". */
export const ANSWER_MODEL = 'claude-sonnet-5-5';

const client = (apiKey: string, timeout = 20_000) =>
	new Anthropic({ apiKey, timeout, maxRetries: 1 });

const textOf = (content: Anthropic.ContentBlock[]) =>
	content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join('');

/** Anthropic's own search tool, run on their side: the question words go there, nothing else. */
const WEB_TOOL = { type: 'web_search_20260318', name: 'web_search', max_uses: 3 } as const;

/** The page behind one citation, or null (only the API's own web citations count). */
function citedPage(c: { type: string; url?: string; title?: string | null }): WebSource | null {
	return c.type === 'web_search_result_location' && c.url ? webSource(c.url, c.title) : null;
}

/** A finished reply as pieces: each text block's words, then its citations. */
export async function* piecesOfBlocks(content: Anthropic.ContentBlock[]): AsyncGenerator<Piece> {
	for (const b of content) {
		if (b.type !== 'text') continue;
		yield b.text;
		yield { cites: (b.citations ?? []).flatMap((c) => citedPage(c) ?? []) };
	}
}

/**
 * A stream of events as pieces: the words as they are written, and at the end of each text
 * block the citations that came with it. A refusal ends the answer with an error, so the card
 * says the service did not reply instead of showing half of nothing.
 */
export async function* piecesOf(
	events: AsyncIterable<Anthropic.Messages.RawMessageStreamEvent>
): AsyncGenerator<Piece> {
	const cites = new Map<number, WebSource[]>();
	for await (const e of events) {
		if (e.type === 'content_block_start') {
			if (e.content_block.type === 'text') cites.set(e.index, []);
		} else if (e.type === 'content_block_delta') {
			if (e.delta.type === 'text_delta') yield e.delta.text;
			else if (e.delta.type === 'citations_delta') {
				const page = citedPage(e.delta.citation);
				if (page) cites.get(e.index)?.push(page);
			}
		} else if (e.type === 'content_block_stop') {
			const done = cites.get(e.index);
			if (done) {
				cites.delete(e.index);
				yield { cites: done };
			}
		} else if (e.type === 'message_delta' && e.delta.stop_reason === 'refusal') {
			throw new Error('the model refused');
		}
	}
}

function params(
	question: string,
	passages: Passage[],
	history: Turn[] | undefined,
	web: boolean
): Anthropic.MessageCreateParamsNonStreaming {
	return {
		model: ANSWER_MODEL,
		max_tokens: 4000,
		system: rulesFor(web),
		output_config: { effort: 'low' },
		...(web ? { tools: [WEB_TOOL] } : {}),
		messages: [{ role: 'user', content: askBlock(question, passages, history) }]
	};
}

/** The request was turned down because of the tool (not enabled for this key's organisation). */
const toolRefused = (e: unknown) =>
	e instanceof Anthropic.APIError && (e.status === 400 || e.status === 403);

export function claudeAnswerer(apiKey: string): Answerer {
	// A search turn can take a while: the web search runs on Anthropic's side.
	const api = () => client(apiKey, 60_000);
	return {
		model: ANSWER_MODEL,
		async answer(question, passages, history, opts: AnswerOptions = {}): Promise<Drafted> {
			const web = opts.web ?? false;
			const send = (useWeb: boolean) =>
				api().messages.create(params(question, passages, history, useWeb));
			let res: Anthropic.Message;
			try {
				res = await send(web);
			} catch (e) {
				if (!web || !toolRefused(e)) throw e;
				console.error('web search was refused, answering without it', (e as Error).message);
				res = await send(false);
			}
			if (res.stop_reason === 'refusal') return { found: false, sentences: [] };
			const sentences: DraftSentence[] = [];
			let follow: string[] | undefined;
			for await (const item of sentencesFrom(piecesOfBlocks(res.content), { web })) {
				if ('follow' in item) follow = item.follow;
				else sentences.push(item);
			}
			return { found: sentences.length > 0, sentences, follow };
		},
		stream(question, passages, history, opts: AnswerOptions = {}): AsyncIterable<AnswerItem> {
			// Plain lines, not JSON, so each can be shown once it is finished. A line whose
			// numbers do not check out is dropped in ask.ts, never shown. A web citation arrives
			// with its text block, so a web line waits for the end of its block (sentencesFrom).
			const web = opts.web ?? false;
			async function* run(): AsyncGenerator<Piece> {
				let useWeb = web;
				let started = false;
				for (;;) {
					try {
						const stream = api().messages.stream(params(question, passages, history, useWeb));
						for await (const piece of piecesOf(stream)) {
							started = true;
							yield piece;
						}
						return;
					} catch (e) {
						if (!useWeb || started || !toolRefused(e)) throw e;
						// Most likely web search is not enabled for the key's organisation in the
						// Claude Console: say so in the log, and still answer without it.
						console.error('web search was refused, answering without it', (e as Error).message);
						useWeb = false;
					}
				}
			}
			return sentencesFrom(run(), { web });
		}
	};
}

const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'] as const;
type ImageType = (typeof IMAGE_TYPES)[number];

function base64(bytes: Uint8Array): string {
	let s = '';
	for (let i = 0; i < bytes.length; i += 0x8000)
		s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
	return btoa(s);
}

export function claudeReader(apiKey: string): Reader {
	return {
		model: CLAUDE_MODEL,
		async read(bytes, mime) {
			const image = IMAGE_TYPES.includes(mime as ImageType);
			if (!image && mime !== 'application/pdf') return '';
			const source = image
				? ({
						type: 'image',
						source: { type: 'base64', media_type: mime as ImageType, data: base64(bytes) }
					} as const)
				: ({
						type: 'document',
						source: { type: 'base64', media_type: 'application/pdf', data: base64(bytes) }
					} as const);
			const res = await client(apiKey).messages.create({
				model: CLAUDE_MODEL,
				max_tokens: 8000,
				output_config: { effort: 'low' },
				messages: [
					{
						role: 'user',
						content: [
							source,
							{
								type: 'text',
								text: 'Write out every word you can read here, as plain text in reading order. No description, no commentary. Answer with nothing if there are no words.'
							}
						]
					}
				]
			});
			if (res.stop_reason === 'refusal') return '';
			return textOf(res.content).trim();
		}
	};
}
