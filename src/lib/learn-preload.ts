// What the Academy may fetch ahead of a tap (docs/PERFORMANCE.md "Academy and guides,
// 2026-12-05"). Two rules, tested in learn-preload.spec.ts:
//
// 1. Only a plain read. Never the exam (its load opens the person's draw, a write), never a
//    form's answer, never anything a mark has still to change: the next lesson is fetched ahead
//    only once this lesson is done, so the copy already carries the tick.
// 2. Only the Academy's own read-only places that the tab may keep a copy of
//    (`isInstantMemory`, instant.ts): fetched once in an idle moment, so the first tap on
//    Library or Progress shows at once and the fresh data follows as on any revisit.
import { isInstantMemory } from './instant.js';

/** Where the lesson's lead button goes once the lesson is done; null for the exam (never
 *  fetched ahead) and while the lesson is not done (the mark comes first). */
export function nextLessonHref(o: {
	base: string;
	next: { id: string } | null;
	done: boolean;
	/** A lesson with a check says "Lesson n done" on the next page. */
	hasCheck: boolean;
	n: number;
}): string | null {
	if (!o.done || !o.next) return null;
	return `${o.base}/${o.next.id}${o.hasCheck ? `?done=${o.n}` : ''}`;
}

/** The Academy's read-only places, in the order a person usually opens them. */
export const ACADEMY_PLACES = ['/my/learn', '/my/learn/library', '/my/learn/progress'] as const;

/** How long a place stays warm: the tab's own copy lasts five minutes (TTL_MS in instant.ts). */
export const WARM_FOR_MS = 5 * 60_000;

/** The places worth fetching from `here`: the others, only ones the tab may keep, and not
 *  again while the last copy is still good. */
export function placesToWarm(here: string, warmed: ReadonlyMap<string, number>, now: number) {
	return ACADEMY_PLACES.filter(
		(p) => p !== here && isInstantMemory(p) && now - (warmed.get(p) ?? -Infinity) >= WARM_FOR_MS
	);
}

interface Conn {
	saveData?: boolean;
	effectiveType?: string;
}

/** Not on a metered or very slow connection: a fetch nobody asked for is not free there. */
export function mayFetchAhead(conn: Conn | undefined): boolean {
	return !conn?.saveData && !/(^|-)2g$/.test(conn?.effectiveType ?? '');
}

const idle = (run: () => void) =>
	typeof window.requestIdleCallback === 'function'
		? window.requestIdleCallback(run, { timeout: 2000 })
		: window.setTimeout(run, 300);

const warmed = new Map<string, number>();

/**
 * The data request a tap on an Academy place makes while the frame around it is still good:
 * the page's own data only (root layout, team layout, page: "001"). The tab's store keeps a
 * copy under exactly this address (`dataKey` in instant.ts), so asking for it ahead is what
 * makes the tap instant. `preloadData` is not used: it holds one page at a time, and a reload
 * of the frame in flight makes it ask for all three parts, a copy no tap would match. If
 * SvelteKit ever names this differently the fetch is simply wasted, never wrong.
 */
export const placeDataUrl = (path: string) => `${path}/__data.json?x-sveltekit-invalidated=001`;

/** After the page's own start-up requests (some of them empty the tab's store). */
const SETTLE_MS = 1500;

/**
 * From an Academy place's `onMount`: fetch the sibling places' data one after another in an
 * idle moment. GET only, through the page's own `fetch` (so the tab's store keeps the copies).
 * Their code is already fetched by the tab strip and the sidebar (`preload-code="viewport"`).
 * Never throws.
 */
export function warmAcademy(here: string): void {
	if (typeof window === 'undefined') return;
	if (!mayFetchAhead((navigator as Navigator & { connection?: Conn }).connection)) return;
	window.setTimeout(
		() =>
			idle(async () => {
				for (const p of placesToWarm(here, warmed, Date.now())) {
					if (document.visibilityState !== 'visible') return;
					warmed.set(p, Date.now());
					try {
						const res = await window.fetch(placeDataUrl(p));
						await res.text();
						if (!res.ok) warmed.delete(p);
					} catch {
						warmed.delete(p);
					}
				}
			}),
		SETTLE_MS
	);
}

/** From a lesson page: fetch the next lesson once this one is done. Returns a cancel. */
export function preloadWhenIdle(
	href: string | null,
	preload: (href: string) => Promise<unknown>
): () => void {
	if (!href || typeof window === 'undefined') return () => {};
	if (!mayFetchAhead((navigator as Navigator & { connection?: Conn }).connection)) return () => {};
	let live = true;
	idle(() => {
		if (live && document.visibilityState === 'visible') void preload(href).catch(() => {});
	});
	return () => (live = false);
}
