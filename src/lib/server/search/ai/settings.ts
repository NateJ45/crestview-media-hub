// The four AI switches. Each is off until an admin turns it on (search.ai), and does
// nothing unless its provider exists. The exception is web search for answers (`ai.web`): it is
// ON until an admin turns it off (Nathan, 2026-12-12), but only ever works while Ask is on. The sentences are what the admin reads before turning
// it on: what is sent where, and that it may cost money.
import { audit } from '../../db.js';
import { AI_FEATURES, AI_WORDS, type AiFeature, type AiState } from '#lib/search/ai-words.js';
import type { Providers } from './provider.js';

export { AI_FEATURES, AI_WORDS, type AiFeature, type AiState };

const providerFor: Record<AiFeature, keyof Providers> = {
	ocr: 'read',
	meaning: 'embed',
	ask: 'answer',
	web: 'answer'
};

export async function aiStates(db: D1Database, providers: Providers): Promise<AiState[]> {
	const { results } = await db
		.prepare(`SELECT key, value FROM search_settings`)
		.all<{ key: string; value: string }>();
	const set = new Map(results.map((r) => [r.key, r.value]));
	return AI_FEATURES.map((feature) => {
		// Web search is on unless an admin switched it off; it needs Ask to be on as well.
		const wanted =
			feature === 'web' ? set.get('ai.web') !== 'off' : set.get(`ai.${feature}`) === 'on';
		const ready =
			!!providers[providerFor[feature]] && (feature !== 'web' || set.get('ai.ask') === 'on');
		return { feature, wanted, ready, on: wanted && ready };
	});
}

export async function aiOn(
	db: D1Database,
	providers: Providers,
	feature: AiFeature
): Promise<boolean> {
	return (await aiStates(db, providers)).find((s) => s.feature === feature)!.on;
}

export async function setAi(
	db: D1Database,
	feature: AiFeature,
	on: boolean,
	by: string,
	now = new Date()
): Promise<void> {
	await db
		.prepare(
			`INSERT INTO search_settings (key, value, updated_by, updated_at) VALUES (?1, ?2, ?3, ?4)
			 ON CONFLICT (key) DO UPDATE SET value = ?2, updated_by = ?3, updated_at = ?4`
		)
		.bind(`ai.${feature}`, on ? 'on' : 'off', by, now.toISOString())
		.run();
	await audit(db, by, 'search-ai', { feature, on });
}

/** Count one use; false once the day's limit is reached (a ceiling on cost). */
export async function countUse(
	db: D1Database,
	feature: AiFeature,
	day: string,
	limit: number
): Promise<boolean> {
	const r = await db
		.prepare(
			`INSERT INTO search_ai_counts (day, feature, n) VALUES (?1, ?2, 1)
			 ON CONFLICT (day, feature) DO UPDATE SET n = n + 1 WHERE n < ?3`
		)
		.bind(day, feature, limit)
		.run();
	return r.meta.changes > 0;
}
