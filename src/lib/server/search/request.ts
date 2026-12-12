// What the search endpoints and pages share: who is asking (from locals, never the request)
// and which AI providers are switched on here.
import { env } from 'cloudflare:workers';
import { dev } from '$app/env';
import { todayIso } from '../db.js';
import { providersFor, type AiEnv } from './ai/providers.js';
import { aiOn, aiStates } from './ai/settings.js';
import type { Providers } from './ai/provider.js';
import type { QueryViewer } from './viewer.js';
import { viewerOf as chatViewerOf } from '../chat.js';

export const viewerOf = (locals: App.Locals): QueryViewer => {
	// Chat rooms follow the person as chat sees them (personKey), not only the On rota name.
	const chat = chatViewerOf(locals);
	return {
		roles: locals.roles,
		rota: locals.onRota ? locals.rota : null,
		today: todayIso(),
		chat: { key: chat.key, rota: chat.rota }
	};
};

/** May answers search the web? On by default; an admin can switch it off (`ai.web`). */
export const webSearchOn = (providers: Providers) => aiOn(env.DB, providers, 'web');

/** The providers, with only the features an admin has switched on left in. */
export async function liveProviders(): Promise<Providers> {
	const all = await providersFor(env as unknown as AiEnv, { dev });
	const on = new Map((await aiStates(env.DB, all)).map((s) => [s.feature, s.on]));
	return {
		embed: on.get('meaning') ? all.embed : null,
		read: on.get('ocr') ? all.read : null,
		answer: on.get('ask') ? all.answer : null
	};
}
