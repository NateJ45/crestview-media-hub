// The signed-in frame's streamed values (docs/PERFORMANCE.md "The frame load, 2026-12-10").
//
// The team and leaders' layouts return the rail, the counts, thanks, faces and the sidebar card as
// promises (`streamedLater` in #lib/server/stream.ts), so a change of workspace draws the frame and
// the page without waiting for them. `frameValue` is how the frame reads one: a plain value as it
// is (the worship-team layout still awaits its rail), a streamed one once it has arrived. Until
// then it gives the value this person's frame last had under that key (a background refresh of the
// bell never blanks it), else undefined, and the component draws its calm stand-in: no number, no
// red, the same size. On the server (module state there is shared by every request) a streamed
// value is always undefined and nothing is kept: the first paint shows the stand-in.
import { browser } from '$app/env';
import type { RailData, RailSunday } from './top-rail.js';

const arrived = new WeakMap<Promise<unknown>, unknown>();
const watching = new WeakSet<Promise<unknown>>();
const last = new Map<string, unknown>();
let tick = $state(0);

function isPromise(v: unknown): v is Promise<unknown> {
	return !!v && typeof (v as { then?: unknown }).then === 'function';
}

/** Whose frame this is: the rota name shown (a guardian looking at a child is that child). */
function ownerOf(data: Record<string, unknown> | null | undefined): string {
	return String(data?.rota ?? '');
}

/**
 * The value of `key` in layout data now, or undefined while a streamed one is on its way and this
 * person's frame has never had one. Reactive: read it inside `$derived` or markup.
 */
export function frameValue<T>(
	data: Record<string, unknown> | null | undefined,
	key: string
): T | undefined {
	void tick;
	const v = data?.[key];
	if (!isPromise(v)) return v as T | undefined;
	if (!browser) return undefined;
	if (arrived.has(v)) return arrived.get(v) as T;
	const slot = `${ownerOf(data)}\u0000${key}`;
	if (!watching.has(v)) {
		watching.add(v);
		v.then(
			(x) => {
				arrived.set(v, x);
				last.set(slot, x);
				tick++;
			},
			() => {}
		);
	}
	return last.get(slot) as T | undefined;
}

/** True while `key` is a streamed value that has not arrived and has no earlier value to show. */
export function framePending(
	data: Record<string, unknown> | null | undefined,
	key: string
): boolean {
	return frameValue(data, key) === undefined && isPromise(data?.[key]);
}

/**
 * The top rail's data now: the streamed `rail` once it is in, with the chip's Sunday from the
 * awaited `railSunday` (so the chip is drawn with the frame). `pending` while the counts, the bell's
 * list and the live clock are still on their way: the bell shows no number and says "Checking".
 * Undefined on a page without the rail.
 */
export function railNow(
	data: Record<string, unknown> | null | undefined
): (RailData & { pending: boolean }) | undefined {
	const rail = frameValue<RailData>(data, 'rail');
	const hasSunday = !!data && 'railSunday' in data;
	if (!rail && !hasSunday) return undefined;
	const sunday = hasSunday
		? ((data!.railSunday as RailSunday | null) ?? null)
		: (rail?.sunday ?? null);
	return {
		hasSundays: rail?.hasSundays ?? false,
		forYou: 0,
		needs: null,
		live: null,
		...rail,
		sunday,
		pending: !rail
	};
}
