// The search's share of the 5-minute pull: bring the index up to date (the rota rows, and
// anything dated), then work the AI queues when an admin has them on. Never throws.
import { dev } from '$app/env';
import { todayIso } from '../db.js';
import { refreshIndex } from './refresh.js';
import { providersFor, type AiEnv } from './ai/providers.js';
import { aiStates } from './ai/settings.js';
import { embedPending } from './ai/meaning.js';
import { queueGuidePictures, runReads, wikiFetcher } from './ai/ocr.js';
import { libraryFetcher, queueLibraryScans } from './library.js';

export async function indexAfterPull(
	env: AiEnv & { DB: D1Database; MEDIA?: R2Bucket }
): Promise<void> {
	try {
		const providers = await providersFor(env, { dev });
		const on = new Map((await aiStates(env.DB, providers)).map((s) => [s.feature, s.on]));
		if (on.get('ocr') && providers.read) {
			await queueGuidePictures(env.DB);
			await queueLibraryScans(env.DB);
			const wiki = wikiFetcher(env.DB);
			const files = env.MEDIA ? libraryFetcher(env.DB, env.MEDIA) : wiki;
			await runReads(env.DB, providers.read, (item) =>
				item.source === 'library' ? files(item) : wiki(item)
			);
		}
		await refreshIndex(env.DB, { today: todayIso() });
		if (on.get('meaning') && providers.embed) await embedPending(env.DB, providers.embed);
	} catch (e) {
		console.error('search index after pull failed', e);
	}
}
