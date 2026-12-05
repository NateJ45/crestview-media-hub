// Runs the hub's outside-service producers from the pull (README "Hub integrations"). Kept apart
// from hub-events.ts (the helpers the producers import) so there is no import cycle.
import type { HubEvent } from '#lib/hub-events.js';
import type { ServiceKey } from '#lib/hub-services.js';
import { storeHubEvents, type Producer, type ProducerCtx } from './hub-events.js';
import { servicesOn } from './hub-services.js';
import { producePcoExtras } from './pco-extras.js';
import { producePpChecks } from './pp-checks.js';
import { produceSubsplashEvents } from './subsplash-events.js';
import { produceYoutubeEvents } from './youtube-events.js';
import { produceWeatherEvents } from './weather-events.js';
import { produceMonitorEvents } from './monitor-events.js';
import { produceSongSummary } from './song-summary.js';

/** The producers, by the switch that turns each on. Each file exports one function. */
export const PRODUCERS: { service: ServiceKey; run: Producer }[] = [
	{ service: 'ppChecks', run: producePpChecks },
	{ service: 'pcoExtras', run: producePcoExtras },
	{ service: 'subsplashEvents', run: produceSubsplashEvents },
	{ service: 'youtubeEvents', run: produceYoutubeEvents },
	{ service: 'weather', run: produceWeatherEvents },
	{ service: 'monitor', run: produceMonitorEvents },
	{ service: 'songSummary', run: produceSongSummary }
];

/**
 * The one exported function the pull calls: run every producer whose switch is on and store what
 * they found. Returns the events that were new. Never throws.
 */
export async function runHubEvents(
	db: D1Database,
	env: Record<string, unknown>,
	opts: { now?: Date; fetch?: typeof fetch; producers?: typeof PRODUCERS } = {}
): Promise<HubEvent[]> {
	try {
		const on = await servicesOn(db);
		const ctx: ProducerCtx = {
			db,
			env,
			now: opts.now ?? new Date(),
			fetch: opts.fetch ?? fetch
		};
		const fresh: HubEvent[] = [];
		for (const p of opts.producers ?? PRODUCERS) {
			if (!on.has(p.service)) continue;
			try {
				const found = await p.run(ctx);
				const before = await storeHubEvents(db, found);
				if (before) fresh.push(...found.slice(0, 50));
			} catch (e) {
				console.error(`hub producer ${p.service} failed`, (e as Error)?.name);
			}
		}
		return fresh;
	} catch (e) {
		console.error('hub events failed', (e as Error)?.name);
		return [];
	}
}
