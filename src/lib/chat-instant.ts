// Instant room switching (docs/REFERENCE.md "Team chat", "Instant room switching";
// docs/PERFORMANCE.md "Chat room switching, 2026-12-05"). The tab keeps the last answer of each
// room it has opened or warmed (the room's page details and its messages, one request:
// /my/chat/api?room=...&info=1), so a click on a room shows it at once and the fresh answer
// replaces it in place.
//
// The rules:
//   - Memory only: never localStorage, a cookie or the service worker. Gone on reload and on
//     sign-out (a document POST), and dropped if the person changes (`own`).
//   - A copy is only a first paint. Every switch asks the hub again, and the hub re-derives access
//     through `accessForRoom` on that request; a room this person may no longer open answers 404,
//     which drops the copy and shows the same plain "Not found".
//   - Nothing here writes. Warming a room is the same GET the room makes when it opens; it never
//     marks anything read (only the open room posts `read`).
//   - Unsent words: the composer tells this store what is in the field, so coming back to a room
//     shows what was typed in this tab, not the older draft that came with the copy.
//
// The store is a factory with its fetch, clock and callbacks passed in (tested in
// chat-instant.spec.ts); the page's one instance is in chat-instant-client.ts.

/** The messages answer of the JSON door, as far as this store reads it. */
export interface RoomReplyLike {
	info?: RoomPageLike;
}
/** What the room's page shows (server/chat-room-page.ts). */
export interface RoomPageLike {
	room: { id: string; draft?: string };
	crewRoom: unknown;
}

export type RoomFetched<R> = { reply: R; gone: false } | { reply: null; gone: boolean };

export interface RoomMemoryDeps {
	fetch: typeof fetch;
	now: () => number;
	/** The page details of a room differ from the copy that was shown. */
	onFresh: (id: string) => void;
	/** The hub says this person may not open the room (any more). */
	onGone: (id: string) => void;
}

/** An answer this fresh is used as it is: no second request for the same room. */
export const FRESH_MS = 3000;
/** A room warmed this recently is not warmed again. */
export const WARM_MS = 30_000;
/** A copy older than this is not shown first; the room loads the plain way. */
export const MAX_AGE_MS = 30 * 60_000;
export const MAX_ROOMS = 40;
/** How many rooms one pass gets ready: every room in the list, short of what the memory holds. */
export const WARM_ALL = MAX_ROOMS - 4;
/**
 * The first dozen (something new, then spoken in last) follow each other closely; the rest are
 * spread out. All 36 at once, three requests each, was about 100 requests in nine seconds every
 * time Chat opened (docs/PERFORMANCE.md "Full pass, 2026-12-19").
 */
export const WARM_SOON = 12;
export const WARM_GAP_MS = 250;
export const WARM_LATER_MS = 1200;
/** When the room at this place in the pass is asked for, from the start of the pass. */
export const warmDelay = (i: number) =>
	Math.min(i, WARM_SOON) * WARM_GAP_MS + Math.max(0, i - WARM_SOON) * WARM_LATER_MS;
/** On a connection that asks to save data: only the rooms with something new and the top few. */
export const WARM_FEW = 6;
/** A full pass is made again this often, before the copies grow too old to paint from. */
export const WARM_AGAIN_MS = 20 * 60_000;

/**
 * Which rooms to get ready now, in order. A full pass takes every room in the list,
 * the ones with something new first, then by when they were last spoken in; in between, only a room whose unread count has changed since it was
 * last got ready. Never the room on screen.
 */
export function warmPlan(o: {
	rooms: { id: string; unread: number; lastAt?: string | null }[];
	here: string | null;
	warmedAt: ReadonlyMap<string, number>;
	full: boolean;
	few?: boolean;
}): string[] {
	const fresh = o.rooms.filter((r) => r.unread > 0 && o.warmedAt.get(r.id) !== r.unread);
	const rest = o.full
		? o.rooms
				.filter((r) => !fresh.includes(r))
				.toSorted((a, b) => (b.lastAt ?? '').localeCompare(a.lastAt ?? ''))
		: [];
	return [...new Set([...fresh, ...rest].map((r) => r.id))]
		.filter((id) => id !== o.here)
		.slice(0, o.few ? WARM_FEW : WARM_ALL);
}

export const roomApi = (id: string) => `/my/chat/api?room=${encodeURIComponent(id)}&info=1`;

interface Entry<R, P> {
	page: P;
	reply: R;
	at: number;
}

export function createRoomMemory<R extends RoomReplyLike, P extends RoomPageLike = RoomPageLike>(
	deps: RoomMemoryDeps
) {
	const rooms = new Map<string, Entry<R, P>>();
	const flying = new Map<string, Promise<RoomFetched<R>>>();
	const drafts = new Map<string, string>();
	let owner: string | null = null;

	function clear() {
		rooms.clear();
		flying.clear();
		drafts.clear();
	}

	function put(id: string, page: P, reply: R) {
		rooms.delete(id);
		rooms.set(id, { page, reply, at: deps.now() });
		while (rooms.size > MAX_ROOMS) rooms.delete(rooms.keys().next().value as string);
	}

	/** The page details without the draft (the field is the composer's), for "did it change". */
	const shape = (p: P) => JSON.stringify({ ...p, room: { ...p.room, draft: '' } });

	function withDraft(id: string, page: P): P {
		return drafts.has(id) ? { ...page, room: { ...page.room, draft: drafts.get(id) } } : page;
	}

	/** Ask the hub for a room: its page details and messages. One request at a time per room. */
	function get(id: string, f: typeof fetch = deps.fetch): Promise<RoomFetched<R>> {
		const going = flying.get(id);
		if (going) return going;
		const mine = owner;
		const job = (async (): Promise<RoomFetched<R>> => {
			try {
				const res = await f(roomApi(id), { headers: { accept: 'application/json' } });
				if (res.status === 404 || res.status === 403) {
					rooms.delete(id);
					return { reply: null, gone: true };
				}
				if (!res.ok) return { reply: null, gone: false };
				const reply = (await res.json()) as R;
				if (!reply.info || reply.info.room.id !== id) return { reply: null, gone: false };
				// The person changed while this was in the air: the answer is not theirs to keep.
				if (mine === owner) put(id, reply.info as P, reply);
				return { reply, gone: false };
			} catch {
				// Offline: a copy that is shown stays; the room's own poll asks again.
				return { reply: null, gone: false };
			}
		})();
		flying.set(id, job);
		void job.finally(() => flying.get(id) === job && flying.delete(id));
		return job;
	}

	return {
		/** Whose rooms these are (an opaque id). A different person drops everything. */
		own(who: string) {
			if (owner !== null && who !== owner) clear();
			owner = who;
		},

		/**
		 * The room's page details for the page load. `switching` is a move to a room that is not the
		 * one on screen: a copy answers at once and the hub is asked behind it. A load of the room
		 * already on screen (after an action, or the refresh this store asked for) is always the
		 * hub's own answer. `'gone'` is the plain 404; null a failed request with no copy to show.
		 */
		async open(id: string, switching: boolean, f?: typeof fetch): Promise<P | 'gone' | null> {
			const hit = rooms.get(id);
			const age = hit ? deps.now() - hit.at : Infinity;
			if (hit && age < FRESH_MS) return withDraft(id, hit.page);
			if (hit && switching && age < MAX_AGE_MS) {
				const before = shape(hit.page);
				void get(id).then((r) => {
					if (r.gone) deps.onGone(id);
					else if (r.reply?.info && shape(r.reply.info as P) !== before) deps.onFresh(id);
				});
				return withDraft(id, hit.page);
			}
			const r = await get(id, f);
			if (r.gone) return 'gone';
			if (!r.reply?.info) return null;
			return withDraft(id, r.reply.info as P);
		},

		/** The last messages answer for a room, to draw before the fresh one lands. */
		messages(id: string): R | null {
			const hit = rooms.get(id);
			return hit && deps.now() - hit.at < MAX_AGE_MS ? hit.reply : null;
		},

		/**
		 * For a room's first load: the request already in the air for it, or an answer that has
		 * just landed, so opening a room is one request, not two. Null: ask the hub yourself.
		 */
		first(id: string): Promise<RoomFetched<R>> | null {
			const going = flying.get(id);
			if (going) return going;
			const hit = rooms.get(id);
			return hit && deps.now() - hit.at < FRESH_MS
				? Promise.resolve({ reply: hit.reply, gone: false })
				: null;
		},

		/** The open room read its messages again: keep the copy current (its age is unchanged). */
		remember(id: string, reply: R) {
			const hit = rooms.get(id);
			if (hit) hit.reply = { ...reply, info: hit.reply.info };
		},

		/** Get a room ready before it is asked for (a pointer over its link, an unread count). */
		warm(id: string) {
			const hit = rooms.get(id);
			if (flying.has(id) || (hit && deps.now() - hit.at < WARM_MS)) return;
			void get(id);
		},

		/** What is in the room's field right now, in this tab ('' once sent). */
		draft(id: string, text: string) {
			drafts.set(id, text);
		},

		forget(id: string) {
			rooms.delete(id);
			drafts.delete(id);
		},
		clear,
		has: (id: string) => rooms.has(id),
		size: () => rooms.size
	};
}
