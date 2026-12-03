// Claude Haiku through the official SDK, for "Ask the hub" and for reading pictures. Loaded
// only when ANTHROPIC_API_KEY exists and an admin has switched the feature on.
import Anthropic from '@anthropic-ai/sdk';
import {
	ANSWER_RULES,
	STREAM_RULES,
	historyBlock,
	passageBlock,
	sentencesFrom,
	type Answerer,
	type Drafted,
	type Reader
} from './provider.js';

export const CLAUDE_MODEL = 'claude-haiku-5-5';

const client = (apiKey: string) => new Anthropic({ apiKey, timeout: 20_000, maxRetries: 1 });

const textOf = (content: Anthropic.ContentBlock[]) =>
	content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join('');

const SCHEMA = {
	type: 'object',
	additionalProperties: false,
	required: ['found', 'sentences'],
	properties: {
		found: { type: 'boolean' },
		sentences: {
			type: 'array',
			items: {
				type: 'object',
				additionalProperties: false,
				required: ['text', 'sources'],
				properties: {
					text: { type: 'string' },
					sources: { type: 'array', items: { type: 'integer' } }
				}
			}
		}
	}
};

export function claudeAnswerer(apiKey: string): Answerer {
	return {
		model: CLAUDE_MODEL,
		async answer(question, passages, history): Promise<Drafted> {
			const res = await client(apiKey).messages.create({
				model: CLAUDE_MODEL,
				max_tokens: 4000,
				system: ANSWER_RULES,
				output_config: { effort: 'low', format: { type: 'json_schema', schema: SCHEMA } },
				messages: [
					{
						role: 'user',
						content: `${historyBlock(history)}Passages:\n\n${passageBlock(passages)}\n\nQuestion: ${question}`
					}
				]
			});
			if (res.stop_reason !== 'end_turn') return { found: false, sentences: [] };
			return JSON.parse(textOf(res.content)) as Drafted;
		},
		stream(question, passages, history) {
			// Plain lines, not JSON, so each sentence can be shown once it is finished. A line
			// whose numbers do not check out is dropped in ask.ts, never shown.
			const stream = client(apiKey).messages.stream({
				model: CLAUDE_MODEL,
				max_tokens: 4000,
				system: STREAM_RULES,
				output_config: { effort: 'low' },
				messages: [
					{
						role: 'user',
						content: `${historyBlock(history)}Passages:\n\n${passageBlock(passages)}\n\nQuestion: ${question}`
					}
				]
			});
			async function* pieces() {
				for await (const event of stream) {
					if (event.type === 'content_block_delta' && event.delta.type === 'text_delta')
						yield event.delta.text;
				}
				// A refusal or a cut-off ends the answer where it is: nothing more is shown.
			}
			return sentencesFrom(pieces());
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
