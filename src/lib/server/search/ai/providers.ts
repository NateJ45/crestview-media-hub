// Which providers exist here: from the Worker's binding and secret. Neither is in the account
// until Nathan turns it on (docs/SWITCH.md), so in production today every one is null.
import { ANSWER_RULES, NO_PROVIDERS, type Embedder, type Providers } from './provider.js';
import { fakeProviders } from './fake.js';

export const EMBED_MODEL = '@cf/baai/bge-small-en-v1.5';

export interface AiEnv {
	AI?: { run(model: string, inputs: unknown): Promise<unknown> };
	ANTHROPIC_API_KEY?: string;
	SEARCH_AI_FAKE?: string;
}

export function workersEmbedder(ai: NonNullable<AiEnv['AI']>): Embedder {
	return {
		model: EMBED_MODEL,
		async embed(texts) {
			const out = (await ai.run(EMBED_MODEL, { text: texts })) as { data?: number[][] };
			if (!out?.data || out.data.length !== texts.length) throw new Error('bad embedding reply');
			return out.data;
		}
	};
}

export async function providersFor(env: AiEnv, opts: { dev?: boolean } = {}): Promise<Providers> {
	if (opts.dev && env.SEARCH_AI_FAKE === 'on') return fakeProviders({ pause: 40 });
	const out: Providers = { ...NO_PROVIDERS };
	if (env.AI) out.embed = workersEmbedder(env.AI);
	if (env.ANTHROPIC_API_KEY) {
		// Loaded only when there is a key, so the SDK costs nothing while switched off.
		const claude = await import('./claude.js');
		out.answer = claude.claudeAnswerer(env.ANTHROPIC_API_KEY);
		out.read = claude.claudeReader(env.ANTHROPIC_API_KEY);
	}
	return out;
}

export { ANSWER_RULES };
