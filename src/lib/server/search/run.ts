// One search, start to finish, for the query endpoint and the results page: the index brought
// up to date, the viewer's scope, a direct answer if the words are a question the hub knows,
// then the ranked rows (blended with meaning-based matches when an admin has that on).
import { hasChatFilters, parseFilters } from '#lib/chat-hub.js';
import { parseIntent } from '#lib/search/intents.js';
import type { Filters, QueryResponse } from '#lib/search/kinds.js';
import { refreshIndex } from './refresh.js';
import { scopeFor, type QueryViewer } from './viewer.js';
import { searchChatFiltered, searchUnits, synonymGroups, type SearchOptions } from './query.js';
import { answerIntent } from './structured.js';
import { nearest } from './ai/meaning.js';
import type { Embedder } from './ai/provider.js';

export interface RunOptions extends Omit<SearchOptions, 'filters' | 'meaning'> {
	filters?: Filters;
	/** Only when meaning-based search is switched on. */
	embedder?: Embedder | null;
}

export async function runSearch(
	db: D1Database,
	viewer: QueryViewer,
	q: string,
	opts: RunOptions = {}
): Promise<QueryResponse> {
	const start = performance.now();
	await refreshIndex(db, { today: viewer.today });
	const scope = await scopeFor(db, viewer);
	// Chat filters (build E): `from:pat in:help-desk has:file after:2026-12-01 mic`. Only chat rows
	// are looked at, through the same visibility rule; the rest of the words are the usual match.
	const typed = parseFilters(q);
	if (hasChatFilters(typed.f)) {
		const { ranked: _r, ...rest } = await searchChatFiltered(db, scope, typed.words, typed.f, {
			perGroup: opts.perGroup,
			// `is:saved` is about the asker's own list: their chat key, never a typed name.
			person: viewer.chat?.key ?? viewer.rota ?? ''
		});
		return { ...rest, q, structured: null, ms: Math.round((performance.now() - start) * 10) / 10 };
	}
	const intent = parseIntent(q, viewer.today, await synonymGroups(db));
	const meaning = opts.embedder
		? await nearest(db, scope, opts.embedder, q).catch((e) => {
				console.error('meaning search failed', (e as Error).message);
				return undefined;
			})
		: undefined;
	const [structured, found] = await Promise.all([
		intent ? answerIntent(db, scope, intent) : null,
		searchUnits(db, scope, q, { ...opts, meaning })
	]);
	const { ranked: _ranked, ...rest } = found;
	// A question the hub answered outright needs no list of pages that share its words.
	return {
		...rest,
		...(structured ? { groups: [], total: 0, partial: false, corrected: null, answer: null } : {}),
		structured,
		ms: Math.round((performance.now() - start) * 10) / 10
	};
}
