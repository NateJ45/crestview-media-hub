<script lang="ts">
	// Pull to refresh, only in the installed app on a touch screen, in the signed-in areas, and
	// never during a live run (rules in src/lib/pull-refresh.ts). Pulling down from the very top
	// of the page shows a small round marker under the header; let go past the line and the
	// page's data loads again (invalidateAll), the same as a coordinator's edit arriving. Desktop,
	// browser tabs and public pages get nothing. Reduced motion: the marker fades in place and
	// never moves or spins. DESIGN.md "Pull to refresh".
	import { onMount } from 'svelte';
	import { reloadPage } from '#lib/reload.js';
	import { page } from '$app/state';
	import Icon from '../Icon.svelte';
	import { device } from '#lib/install.svelte.js';
	import { prefersReducedMotion } from '#lib/motion.js';
	import {
		isPull,
		pullAllowed,
		pullDistance,
		PULL_SKIP,
		PULL_THRESHOLD
	} from '#lib/pull-refresh.js';

	let coarse = $state(false);
	let calm = $state(false);
	let dist = $state(0);
	let top = $state(0);
	let refreshing = $state(false);
	let said = $state('');

	onMount(() => {
		device.start();
		const pointer = matchMedia('(pointer: coarse)');
		const read = () => {
			coarse = pointer.matches;
			calm = prefersReducedMotion();
		};
		read();
		pointer.addEventListener?.('change', read);
		return () => pointer.removeEventListener?.('change', read);
	});

	const live = $derived(!!(page.data as { rail?: { live?: unknown } }).rail?.live);
	const allowed = $derived(
		pullAllowed({ standalone: device.standalone, coarse, path: page.url.pathname, live })
	);
	const ready = $derived(dist >= PULL_THRESHOLD);

	/** True when the touch is inside something that scrolls on its own and is not at its top. */
	function insideScrolled(el: Element | null): boolean {
		for (let n = el; n && n !== document.body; n = n.parentElement) {
			if (n.scrollTop > 0) return true;
		}
		return false;
	}

	async function refresh() {
		refreshing = true;
		said = 'Refreshing';
		const started = performance.now();
		try {
			said = (await reloadPage()) ? 'Up to date' : 'Still loading';
		} catch {
			said = 'Could not refresh';
		}
		// Long enough to be seen, so a quick load does not just flash.
		const wait = Math.max(0, 400 - (performance.now() - started));
		setTimeout(() => {
			refreshing = false;
			dist = 0;
		}, wait);
	}

	$effect(() => {
		if (!allowed) return;
		const root = document.documentElement;
		root.classList.add('pull-on');
		let sx = 0;
		let sy = 0;
		/** null: not following; 'maybe': too short to tell; 'pull': a pull. */
		let state: null | 'maybe' | 'pull' = null;

		const start = (e: TouchEvent) => {
			state = null;
			if (refreshing || e.touches.length !== 1 || window.scrollY > 0) return;
			const target = e.target as Element | null;
			if (target?.closest(PULL_SKIP) || document.querySelector('dialog[open], [aria-modal="true"]'))
				return;
			if (insideScrolled(target)) return;
			sx = e.touches[0].clientX;
			sy = e.touches[0].clientY;
			top = document.getElementById('main')?.getBoundingClientRect().top ?? 0;
			state = 'maybe';
		};
		const move = (e: TouchEvent) => {
			if (!state) return;
			const dx = e.touches[0].clientX - sx;
			const dy = e.touches[0].clientY - sy;
			if (state === 'maybe') {
				if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
				if (!isPull(dx, dy) || window.scrollY > 0) {
					state = null;
					return;
				}
				state = 'pull';
			}
			dist = pullDistance(dy);
		};
		const end = () => {
			if (state === 'pull') {
				if (dist >= PULL_THRESHOLD) void refresh();
				else dist = 0;
			}
			state = null;
		};
		const opts = { passive: true } as const;
		window.addEventListener('touchstart', start, opts);
		window.addEventListener('touchmove', move, opts);
		window.addEventListener('touchend', end, opts);
		window.addEventListener('touchcancel', end, opts);
		return () => {
			root.classList.remove('pull-on');
			window.removeEventListener('touchstart', start);
			window.removeEventListener('touchmove', move);
			window.removeEventListener('touchend', end);
			window.removeEventListener('touchcancel', end);
			dist = 0;
		};
	});

	const shown = $derived(refreshing || dist > 0);
	const progress = $derived(Math.min(1, dist / PULL_THRESHOLD));
</script>

{#if allowed}
	<div
		class="pull"
		class:shown
		class:ready
		class:refreshing
		class:calm
		class:held={dist > 0 && !refreshing}
		style:--pull-top="{top}px"
		style:--pull-y="{calm ? 0 : refreshing ? 48 : dist * 0.75}px"
		style:--pull-o={calm ? progress : refreshing ? 1 : progress}
		style:--pull-turn="{calm ? 0 : progress * 270}deg"
		aria-hidden="true"
	>
		<span class="mark"><Icon name="sync" size={20} /></span>
	</div>
{/if}
<p class="visually-hidden" role="status" aria-live="polite">{said}</p>

<style>
	/* The page itself must not bounce while the marker follows the finger. */
	:global(html.pull-on) {
		overscroll-behavior-y: none;
	}
	.pull {
		position: fixed;
		left: 50%;
		top: var(--pull-top, 0px);
		z-index: var(--z-overlay);
		pointer-events: none;
		opacity: var(--pull-o, 0);
		transform: translate(-50%, calc(var(--pull-y, 0px) - 100%));
		transition:
			transform var(--dur-move) var(--ease-spring),
			opacity var(--dur-2) var(--ease-out);
	}
	.pull:not(.shown) {
		opacity: 0;
	}
	/* While the finger holds it, it follows exactly. */
	.pull.held {
		transition: none;
	}
	.mark {
		display: grid;
		place-items: center;
		width: 40px;
		height: 40px;
		border-radius: 50%;
		background: var(--card);
		color: var(--ink);
		box-shadow: var(--e-2);
		transform: rotate(var(--pull-turn, 0deg));
		transition:
			color var(--dur-1) var(--ease-out),
			background-color var(--dur-1) var(--ease-out);
	}
	.ready .mark,
	.refreshing .mark {
		background: var(--btn);
		color: var(--btnink);
	}
	.refreshing:not(.calm) .mark {
		animation: pull-spin 1s linear infinite;
	}
	/* Reduced motion: it fades in where it sits, below the header, and never moves or spins. */
	.calm {
		transform: translate(-50%, 12px);
		transition: opacity var(--dur-2) linear;
	}
	.calm .mark {
		transform: none;
	}
	@keyframes pull-spin {
		to {
			transform: rotate(1turn);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.pull,
		.mark {
			transition: opacity var(--dur-2) linear;
		}
		.refreshing .mark {
			animation: none;
		}
	}
</style>
