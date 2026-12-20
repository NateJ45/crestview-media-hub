// No wait in the hub lasts forever (docs/DESIGN.md "Waiting"). Three limits, one place:
// - a write (a form, a tick, a button) that gets no answer stops being waited for, so its button
//   comes back (`limitWrites`, put round the page's own `fetch` in hooks.client.ts);
// - a reload of the page's data after a save (`reloadPage`, reload.ts);
// - a part of a page that is still on its way (`ui/Streamed`).
// Giving up never cancels the request: the hub may be half way through it, so it is left to finish
// and the words say it may still have been saved. Tested in time-limit.spec.ts.

/** A write with no answer by now (the hub's own outside calls give up after 25 s). */
export const WRITE_LIMIT_MS = 45_000;
/** The same for a post that carries a file: a 20 MB video on a phone takes minutes. */
export const UPLOAD_LIMIT_MS = 5 * 60_000;
/** The page's data, read again after a save. */
export const RELOAD_LIMIT_MS = 12_000;
/** A part of a page that loads after the rest. */
export const PART_LIMIT_MS = 20_000;

export const SLOW_WORDS =
	'The hub is taking too long to answer. It may still have saved, so check before you try again.';

/** The wait ran out. Its words can be shown as they are. */
export class SlowError extends Error {
	constructor(words = SLOW_WORDS) {
		super(words);
		this.name = 'SlowError';
	}
}

/** `work`, or a `SlowError` once `ms` have passed. The work itself is left alone. */
export function within<T>(work: Promise<T>, ms: number): Promise<T> {
	return new Promise<T>((resolve, reject) => {
		const t = setTimeout(() => reject(new SlowError()), ms);
		work.then(resolve, reject).finally(() => clearTimeout(t));
	});
}

/** Read one part's JSON (a side panel, a sheet's list). Throws when it fails or runs out of time. */
export async function readPart<T>(url: string, limit = PART_LIMIT_MS): Promise<T> {
	const read = async () => {
		const res = await fetch(url, { headers: { accept: 'application/json' } });
		if (!res.ok) throw new Error(String(res.status));
		return (await res.json()) as T;
	};
	return within(read(), limit);
}

/** Does this body carry a file (or raw bytes), so it needs the longer limit? */
export function carriesFile(body: unknown): boolean {
	if (typeof FormData !== 'undefined' && body instanceof FormData)
		return [...body.values()].some((v) => typeof v !== 'string' && v.size > 0);
	return (
		body instanceof Blob ||
		body instanceof ArrayBuffer ||
		ArrayBuffer.isView(body) ||
		(typeof ReadableStream !== 'undefined' && body instanceof ReadableStream)
	);
}

/** `fetch`, with a limit on how long one of the hub's own writes is waited for. Reads, and
 *  anything to another site, go through as they are. */
export function limitWrites(inner: typeof fetch, origin: string): typeof fetch {
	return (input, init) => {
		const req = input instanceof Request ? input : null;
		const method = (init?.method ?? req?.method ?? 'GET').toUpperCase();
		if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') return inner(input, init);
		let same: boolean;
		try {
			same = new URL(req ? req.url : String(input), origin).origin === origin;
		} catch {
			same = false;
		}
		if (!same) return inner(input, init);
		return within(inner(input, init), carriesFile(init?.body) ? UPLOAD_LIMIT_MS : WRITE_LIMIT_MS);
	};
}
