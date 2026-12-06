// What a room shows around its messages (its tool strip, the people column, the pinned list,
// the level and badge cards), remembered in the tab so a room paints whole in one go. Without
// it each part arrives a moment after the messages and pushes them about.
//
// Same rules as the room memory (chat-instant.ts): memory only (never localStorage, a cookie or
// the service worker), dropped when the person changes, and a copy is only a first paint: the
// part always asks the hub again, through the same door, and shows the answer. A refusal drops
// the copy. Getting a room ready ahead uses the same GETs and never writes.
// docs/REFERENCE.md "Instant room switching".

export const EXTRAS_MAX = 160;
export const EXTRAS_AGE_MS = 30 * 60_000;
/** A copy this young is not asked for again when a room is only being got ready. */
export const EXTRAS_WARM_MS = 30_000;

export interface ExtrasDeps {
	fetch: typeof fetch;
	now: () => number;
}

export const extrasUrls = (room: string) => {
	const q = encodeURIComponent(room);
	return {
		hub: `/my/chat/hub?room=${q}`,
		people: `/my/chat/people?room=${q}`,
		pins: `/my/chat/api?room=${q}&pins=1`
	};
};

export function createExtras(deps: ExtrasDeps) {
	const store = new Map<string, { at: number; body: unknown }>();
	const flying = new Map<string, Promise<unknown | null>>();
	// Level and badge cards by person, as the people door last gave them (ChatRoom asks in chunks).
	let cards: Record<string, unknown> = {};
	let owner: string | null = null;
	let epoch = 0;

	function clear() {
		store.clear();
		flying.clear();
		cards = {};
		epoch++;
	}

	function ask(url: string): Promise<unknown | null> {
		const going = flying.get(url);
		if (going) return going;
		const mine = epoch;
		const p: Promise<unknown | null> = (async () => {
			try {
				const res = await deps.fetch(url, { headers: { accept: 'application/json' } });
				if (!res.ok) {
					// Refused or gone: nothing of it stays.
					if (res.status === 404 || res.status === 403) store.delete(url);
					return null;
				}
				const body = (await res.json()) as unknown;
				// An answer that lands after the person changed belongs to nobody here.
				if (mine !== epoch) return null;
				store.delete(url);
				store.set(url, { at: deps.now(), body });
				while (store.size > EXTRAS_MAX) store.delete(store.keys().next().value as string);
				return body;
			} catch {
				return null;
			}
		})();
		flying.set(url, p);
		void p.finally(() => {
			if (flying.get(url) === p) flying.delete(url);
		});
		return p;
	}

	/** The people a people-column answer names. */
	const pidsOf = (body: unknown): string[] =>
		((body as { groups?: { people?: { pid?: string }[] }[] } | null)?.groups ?? []).flatMap((g) =>
			(g.people ?? []).map((p) => p.pid ?? '')
		);

	/** Level and badge cards for people not seen yet, twelve at a time, at most 36 a call. */
	async function ensureCards(pids: string[]): Promise<void> {
		const mine = epoch;
		const want = [...new Set(pids)].filter((p) => p && !(p in cards)).slice(0, 36);
		for (let i = 0; i < want.length; i += 12) {
			try {
				const res = await deps.fetch(`/my/chat/people?cards=${want.slice(i, i + 12).join(',')}`, {
					headers: { accept: 'application/json' }
				});
				if (!res.ok || mine !== epoch) return;
				const more = ((await res.json()) as { cards?: Record<string, unknown> }).cards ?? {};
				if (mine !== epoch) return;
				cards = { ...cards, ...more };
			} catch {
				return;
			}
		}
	}

	return {
		/** Whose copies these are; a different person empties them. */
		own(who: string) {
			// What was got ready before the first room opened is this same person's.
			if (owner !== null && who !== owner) clear();
			owner = who;
		},
		/** The last answer for this address, if there is one young enough to paint from. */
		peek<T>(url: string): T | null {
			const hit = store.get(url);
			if (!hit) return null;
			if (deps.now() - hit.at > EXTRAS_AGE_MS) {
				store.delete(url);
				return null;
			}
			return hit.body as T;
		},
		/** Ask the hub (one request per address at a time) and remember the answer. */
		load<T>(url: string): Promise<T | null> {
			return ask(url) as Promise<T | null>;
		},
		/** Get a room's parts ready before it is opened. GET only. */
		warm(room: string) {
			const u = extrasUrls(room);
			// The tool strip comes inside the room's own answer, so it is not asked for here.
			for (const url of [u.people, u.pins]) {
				const hit = store.get(url);
				if (hit && deps.now() - hit.at < EXTRAS_WARM_MS) continue;
				const going = ask(url);
				// The cards beside the names come with the people, so the column does not grow later.
				if (url === u.people) void going.then((d) => d && ensureCards(pidsOf(d)));
			}
		},
		/** The cards seen so far in this tab. */
		cards<T>(): Record<string, T> {
			return cards as Record<string, T>;
		},
		ensureCards,
		clear,
		size: () => store.size
	};
}
