// Muted looping clips that play only while they are on screen, and only one at a time.
// DESIGN.md "Moments layout strip and play-in-view". The choosing is a pure function
// (`chooseClip`) so the tests can pin it down; `createClipController` is the thin browser part:
// one IntersectionObserver for how much of each clip shows, one wider one that lets a clip load
// when it is within a screen. Nothing autoplays under reduced motion or Save-Data (a manual
// Play still works, and the clip stops when it leaves the screen). Clean-up is `destroy()`.

import { posterFor } from '#lib/poster.js';

/**
 * A clip's poster waits in `data-poster` and is set when the clip comes within a screen (or is
 * played by hand): a `poster` attribute loads at once, wherever the clip is on the page, and the
 * posters below the fold were stealing bandwidth from the first screen.
 */
export function showPoster(video: HTMLVideoElement): void {
	if (video.getAttribute('poster')) return;
	// The smallest copy that fills the clip on this screen (poster.ts); the JPEG when it has none.
	const width = video.clientWidth || innerWidth;
	const want = posterFor(video.dataset.posterSet, width, video.dataset.poster);
	if (want) video.setAttribute('poster', want);
}

/**
 * Every waiting poster is set anyway once the page has loaded and the browser is idle: a clip in
 * a sideways strip is clipped by its row, so the one-screen margin never sees it coming, and a
 * swipe would otherwise show an empty tile while its poster loads.
 */
function posterWhenIdle(video: HTMLVideoElement): void {
	const later = () => {
		const idle = (globalThis as { requestIdleCallback?: (cb: () => void) => number })
			.requestIdleCallback;
		if (idle) idle(() => showPoster(video));
		else setTimeout(() => showPoster(video), 1500);
	};
	if (document.readyState === 'complete') later();
	else addEventListener('load', later, { once: true });
}

/** A clip must be at least this much on screen to be allowed to play. */
export const MIN_RATIO = 0.5;

export type ClipState = {
	id: string;
	/** Share of the clip that is on screen, 0 to 1. */
	ratio: number;
	/** Distance from the clip's centre to the viewport's centre, in pixels (smaller = more centred). */
	distanceFromCentre: number;
};

/**
 * The one clip that should play: among those at least half on screen, the most centred; a tie
 * goes to the more visible one, then to the first in the list. Reduced motion or nothing
 * visible: null (nothing plays by itself).
 */
export function chooseClip(
	clips: readonly ClipState[],
	opts: { reduced?: boolean } = {}
): string | null {
	if (opts.reduced) return null;
	let best: ClipState | null = null;
	for (const c of clips) {
		if (c.ratio < MIN_RATIO) continue;
		if (
			!best ||
			c.distanceFromCentre < best.distanceFromCentre ||
			(c.distanceFromCentre === best.distanceFromCentre && c.ratio > best.ratio)
		)
			best = c;
	}
	return best ? best.id : null;
}

/** True when nothing should start by itself: reduced motion, or the visitor asked to save data. */
export function isCalm(env: {
	reducedMotion: boolean;
	saveData?: boolean;
	effectiveType?: string;
}): boolean {
	return env.reducedMotion || !!env.saveData || env.effectiveType === '2g';
}

type Entry = {
	id: string;
	video: HTMLVideoElement;
	ratio: number;
	/** The visitor paused it: it stays paused until they press Play. */
	userPaused: boolean;
	/** The visitor pressed Play while autoplay is off: it plays until it leaves the screen. */
	manual: boolean;
};

export function createClipController() {
	const entries = new Map<HTMLVideoElement, Entry>();
	let io: IntersectionObserver | undefined;
	let near: IntersectionObserver | undefined;
	let calm: boolean | undefined;
	let frame = 0;
	let serial = 0;

	function isCalmNow(): boolean {
		if (calm === undefined) {
			const nav = navigator as Navigator & {
				connection?: { saveData?: boolean; effectiveType?: string };
			};
			calm = isCalm({
				reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
				saveData: nav.connection?.saveData,
				effectiveType: nav.connection?.effectiveType
			});
		}
		return calm;
	}

	function distance(el: HTMLElement): number {
		const r = el.getBoundingClientRect();
		return Math.hypot(
			r.left + r.width / 2 - innerWidth / 2,
			r.top + r.height / 2 - innerHeight / 2
		);
	}

	function stop(e: Entry) {
		if (!e.video.paused) e.video.pause();
	}

	/** Decide who plays now. Cheap; call it after a scroll (it is coalesced to one per frame). */
	function evaluate() {
		const all = [...entries.values()];
		if (isCalmNow()) {
			// Nothing starts by itself; a manual one stops when it is no longer half on screen.
			for (const e of all) {
				if (e.manual && e.ratio < MIN_RATIO) {
					e.manual = false;
					stop(e);
				}
			}
			return;
		}
		const win = chooseClip(
			all
				.filter((e) => !e.userPaused)
				.map((e) => ({ id: e.id, ratio: e.ratio, distanceFromCentre: distance(e.video) }))
		);
		for (const e of all) {
			if (e.id === win) {
				if (e.video.paused) e.video.play().catch(() => {});
			} else stop(e);
		}
	}

	function schedule() {
		if (frame) return;
		frame = requestAnimationFrame(() => {
			frame = 0;
			evaluate();
		});
	}

	function observers() {
		io ??= new IntersectionObserver(
			(list) => {
				for (const item of list) {
					const e = entries.get(item.target as HTMLVideoElement);
					if (e) e.ratio = item.isIntersecting ? item.intersectionRatio : 0;
				}
				schedule();
			},
			{ threshold: [0, 0.25, 0.5, 0.75, 1] }
		);
		// One screen of margin all round: a clip about to arrive may start loading.
		near ??= new IntersectionObserver(
			(list) => {
				for (const item of list) {
					if (!item.isIntersecting) continue;
					const v = item.target as HTMLVideoElement;
					showPoster(v);
					if (v.preload === 'none') v.preload = 'metadata';
					near?.unobserve(v);
				}
			},
			{ rootMargin: '100% 100% 100% 100%' }
		);
	}

	/**
	 * Svelte action: `use:clips.clip={'some-id'}`. The clip should carry `preload="none"` and its
	 * poster as `data-poster` (see `showPoster`).
	 */
	function clip(video: HTMLVideoElement, id?: string) {
		observers();
		const e: Entry = {
			id: id ?? `clip-${serial++}`,
			video,
			ratio: 0,
			userPaused: false,
			manual: false
		};
		entries.set(video, e);
		io!.observe(video);
		near!.observe(video);
		posterWhenIdle(video);
		return {
			destroy() {
				io?.unobserve(video);
				near?.unobserve(video);
				entries.delete(video);
				stop(e);
			}
		};
	}

	/** The Play / Pause button. Playing one by hand stops the others (one at a time). */
	function toggle(video: HTMLVideoElement) {
		const e = entries.get(video);
		if (!e) return;
		if (video.paused) {
			e.userPaused = false;
			e.manual = true;
			for (const o of entries.values()) if (o !== e) stop(o);
			showPoster(video);
			if (video.preload === 'none') video.preload = 'metadata';
			video.play().catch(() => {});
		} else {
			e.userPaused = true;
			e.manual = false;
			video.pause();
		}
	}

	function destroy() {
		if (frame) cancelAnimationFrame(frame);
		frame = 0;
		for (const e of entries.values()) stop(e);
		entries.clear();
		io?.disconnect();
		near?.disconnect();
		io = near = undefined;
	}

	return { clip, toggle, evaluate: schedule, destroy };
}

export type ClipController = ReturnType<typeof createClipController>;
