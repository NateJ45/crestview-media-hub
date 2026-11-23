<script lang="ts">
	// The public navigation, at every width: a frosted navy pill floating at the bottom of the
	// screen. From 720px every place is a text link; below, three places with an icon over a
	// short label. "Menu" opens the full-screen menu with the rest. The current place has a
	// lighter pill behind it that glides to the next one on a page change (a named view
	// transition element, like the team tab bar). While you scroll, a ruler of fine ticks opens
	// above the links (progress down the page, the section name) and folds away 1.6s after you
	// stop. On a mouse, a link swipes: two panels rise
	// behind it and the label rolls over. See docs/DESIGN.md "Public shell".
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import Icon from '#lib/components/Icon.svelte';
	import { navItems } from '#lib/content/hub.js';
	import { dockState } from './dock-state.svelte.js';
	import { isCurrent } from './helpers.js';
	import { RULER_TICKS, activeTick, pickSection, scrollProgress, tickScales } from './ruler.js';

	let { menuOpen = false, onmenu }: { menuOpen?: boolean; onmenu: () => void } = $props();

	const path = $derived(page.url.pathname.replace(/\/+$/, '') || '/');
	// Phones show the first three places; the rest wait in the Menu.
	const PHONE_PLACES = 3;

	// The ruler. Scroll handlers only set a flag; one rAF per frame reads the page, moves the
	// ticks (transform only) and updates the section name when it changes.
	const IDLE_MS = 1600;
	let open = $state(false);
	let focused = $state(false);
	let section = $state('');
	let ticks: HTMLElement[] = [];
	let lastActive = -1;
	let frame = 0;
	let idle: ReturnType<typeof setTimeout> | undefined;

	function measure() {
		frame = 0;
		const main = document.querySelector('main');
		const progress = scrollProgress(scrollY, document.documentElement.scrollHeight, innerHeight);
		const active = activeTick(progress);
		if (active !== lastActive) {
			const scales = tickScales(active);
			for (let i = 0; i < ticks.length; i++) {
				ticks[i]?.style.setProperty('transform', `scaleY(${scales[i].toFixed(3)})`);
				ticks[i]?.classList.toggle('on', i === active);
			}
			lastActive = active;
		}
		if (main) {
			const h2s = [...main.querySelectorAll('h2')].map((h) => ({
				text: h.textContent ?? '',
				top: h.getBoundingClientRect().top
			}));
			section = pickSection(h2s, innerHeight, main.querySelector('h1')?.textContent ?? '');
		}
	}
	function onscroll() {
		if (scrollY > 32) {
			open = true;
			clearTimeout(idle);
			idle = setTimeout(() => (open = false), IDLE_MS);
		} else {
			open = false;
			clearTimeout(idle);
		}
		if (!frame) frame = requestAnimationFrame(measure);
	}
	onMount(() => {
		addEventListener('scroll', onscroll, { passive: true });
		measure();
		return () => {
			removeEventListener('scroll', onscroll);
			cancelAnimationFrame(frame);
			clearTimeout(idle);
		};
	});
	// A new page starts at the top: fold the ruler and read the new headings.
	$effect(() => {
		void path;
		open = false;
		lastActive = -1;
		const t = setTimeout(() => {
			if (!frame) frame = requestAnimationFrame(measure);
		}, 300);
		return () => clearTimeout(t);
	});
</script>

<nav
	class="dock"
	class:away={dockState.hidden}
	aria-label="Hub"
	aria-hidden={dockState.hidden ? 'true' : undefined}
	inert={dockState.hidden}
	onfocusin={() => (focused = true)}
	onfocusout={() => (focused = false)}
>
	<div class="ruler" class:open={(open || focused) && !dockState.hidden} aria-hidden="true">
		<div class="rin">
			<div class="ticks">
				{#each { length: RULER_TICKS } as _, i (i)}
					<span class="tick" bind:this={ticks[i]}></span>
				{/each}
			</div>
			<p class="sec" aria-live="off">{section}</p>
		</div>
	</div>
	<ul>
		{#each navItems as item, i (item.href)}
			{@const on = isCurrent(path, item.href)}
			<li class:extra={i >= PHONE_PLACES}>
				<a href={item.href} class="item" aria-current={on ? 'page' : undefined}>
					{#if on}<span class="pill" aria-hidden="true"></span>{/if}
					<span class="sw s1" aria-hidden="true"></span>
					<span class="sw s2" aria-hidden="true"></span>
					<span class="ic"><Icon name={item.icon} size={22} /></span>
					<span class="lbl">
						<span class="t">{item.label}</span>
						<span class="t2" aria-hidden="true">{item.label}</span>
					</span>
				</a>
			</li>
		{/each}
		<li>
			<button
				type="button"
				class="item"
				aria-haspopup="dialog"
				aria-expanded={menuOpen}
				onclick={onmenu}
			>
				<span class="sw s1" aria-hidden="true"></span>
				<span class="sw s2" aria-hidden="true"></span>
				<span class="ic"><Icon name="menu" size={22} /></span>
				<span class="lbl">
					<span class="t">Menu</span>
					<span class="t2" aria-hidden="true">Menu</span>
				</span>
			</button>
		</li>
	</ul>
</nav>

<style>
	.dock {
		position: fixed;
		z-index: 25;
		left: 0;
		right: 0;
		bottom: max(16px, env(safe-area-inset-bottom));
		margin-inline: auto;
		width: fit-content;
		max-width: calc(100% - 16px);
		padding: 6px;
		border-radius: var(--r-pill);
		/* Prefixed line first: the build's CSS minifier keeps only the last of the pair. */
		-webkit-backdrop-filter: blur(16px) saturate(1.2);
		backdrop-filter: blur(16px) saturate(1.2);
		background: color-mix(in srgb, var(--chrome) 88%, transparent);
		box-shadow:
			0 0 0 1px rgba(255, 255, 255, 0.14),
			0 14px 32px -10px rgba(2, 16, 40, 0.55);
		/* Named on the blurred element itself, never a wrapper (DESIGN.md "Page transitions"). */
		view-transition-name: dock;
		transition:
			transform var(--dur-3) var(--ease-out),
			opacity var(--dur-3) var(--ease-out);
	}
	/* Out of the way while the footer's poster is on screen. */
	.dock.away {
		transform: translateY(140%);
		opacity: 0;
	}
	/* The ruler opens upward from the pill's bottom anchor: a grid row from 0fr to 1fr, so the
	   page never shifts and nothing is measured in script. */
	.ruler {
		display: grid;
		grid-template-rows: 0fr;
		opacity: 0;
		transition:
			grid-template-rows var(--dur-3) var(--ease-out),
			opacity var(--dur-3) var(--ease-out);
	}
	.ruler.open {
		grid-template-rows: 1fr;
		opacity: 1;
	}
	.rin {
		overflow: hidden;
		min-height: 0;
		display: grid;
		justify-items: center;
		padding-inline: var(--s-4);
	}
	.ticks {
		display: flex;
		align-items: flex-end;
		justify-content: space-between;
		width: min(100%, 22rem);
		height: 19px;
		margin-top: 6px;
		color: var(--side-ink);
	}
	.tick {
		width: 1px;
		height: 5px;
		background: currentColor;
		opacity: 0.4;
		transform-origin: bottom;
		transition:
			transform 140ms var(--ease-out),
			opacity 140ms var(--ease-out);
	}
	.tick:global(.on) {
		background: var(--sky);
		opacity: 1;
	}
	.sec {
		max-width: 100%;
		margin: 4px 0 6px;
		overflow: hidden;
		white-space: nowrap;
		text-overflow: ellipsis;
		font-size: var(--t-xs);
		font-weight: 600;
		line-height: 1.3;
		color: var(--side-ink);
	}
	ul {
		display: flex;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li {
		display: flex;
		flex: 1 1 0;
		min-width: 0;
	}
	li.extra {
		display: none;
	}
	.item {
		position: relative;
		isolation: isolate;
		display: flex;
		flex: 1;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 2px;
		min-width: 4.5rem;
		min-height: 52px;
		padding: 4px 6px;
		border: 0;
		border-radius: var(--r-pill);
		background: transparent;
		color: var(--side-ink);
		font: inherit;
		font-size: var(--tab-label);
		font-weight: 600;
		line-height: 1.2;
		text-decoration: none;
		cursor: pointer;
	}
	.item[aria-current='page'] {
		color: #ffffff;
		font-weight: 700;
	}
	.item:focus-visible {
		outline: 3px solid #ffffff;
		outline-offset: -3px;
	}
	.lbl {
		position: relative;
		display: grid;
		max-width: 100%;
		overflow: hidden;
		white-space: nowrap;
	}
	.t,
	.t2 {
		grid-area: 1 / 1;
		text-overflow: ellipsis;
		overflow: hidden;
	}
	.t2,
	.sw {
		display: none;
	}
	/* The current place: one named element so it glides to the new link on a page change. */
	.pill {
		position: absolute;
		inset: 0;
		z-index: -1;
		border-radius: inherit;
		background: rgba(255, 255, 255, 0.18);
		view-transition-name: dock-indicator;
	}

	@media (min-width: 720px) {
		li,
		li.extra {
			display: flex;
			flex: 0 0 auto;
		}
		.item {
			flex-direction: row;
			min-width: 0;
			min-height: 44px;
			padding: 0 var(--s-4);
			font-size: var(--t-sm);
		}
		.ic {
			display: none;
		}
	}

	/* A mouse (or keyboard focus) gets the swipe: sky then white rise behind the label and
	   the label rolls to a navy copy. About 450ms; nothing moves for reduced motion. */
	@media (min-width: 720px) and (hover: hover) and (pointer: fine) {
		.item {
			overflow: hidden;
		}
		.sw {
			display: block;
			position: absolute;
			inset: 0;
			z-index: -1;
			border-radius: inherit;
			pointer-events: none;
			transform: translateY(101%);
			transition: transform 320ms var(--ease-out);
		}
		.s1 {
			background: var(--sky);
		}
		.s2 {
			background: #ffffff;
			transition-delay: 70ms;
		}
		.t2 {
			display: block;
			color: #032868;
			transform: translateY(110%);
		}
		.t,
		.t2 {
			transition: transform 380ms var(--ease-out);
		}
		.item:hover .sw,
		.item:focus-visible .sw {
			transform: none;
		}
		.item:hover .t,
		.item:focus-visible .t {
			transform: translateY(-110%);
			transition-delay: 70ms;
		}
		.item:hover .t2,
		.item:focus-visible .t2 {
			transform: none;
			transition-delay: 70ms;
		}
		.item:focus-visible {
			outline-offset: -5px;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.dock,
		.ruler,
		.tick {
			transition: none;
		}
		.dock.away {
			transform: none;
		}
		.sw,
		.t,
		.t2 {
			display: none !important;
		}
		.t {
			display: block !important;
		}
		.item:hover {
			background: rgba(255, 255, 255, 0.14);
		}
	}
</style>
