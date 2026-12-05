<script lang="ts">
	// The prayer reader's contents rail (DESIGN.md "Prayer reader"): the reading's parts as quiet
	// links beside the column from 1024px, the one in view marked with the season's colour. It only
	// moves the reader; nothing is stored. Anchor jumps glide unless motion is reduced (the page's
	// own scroll-behavior), and the marker changes colour only, so nothing shifts.
	import type { Landmark } from '#lib/faith/liturgy.js';

	let {
		items,
		label = 'In this reading',
		root = null
	}: {
		items: readonly (Landmark & { major?: boolean })[];
		label?: string;
		/** The scrolling element, when it is not the page itself. */
		root?: HTMLElement | null;
	} = $props();

	let current = $state('');

	// The part in view is the last landmark whose top has passed the upper third of the view.
	$effect(() => {
		if (!items.length) return;
		const target: HTMLElement | Window = root ?? window;
		let frame = 0;
		const measure = () => {
			frame = 0;
			const top = root ? root.getBoundingClientRect().top : 0;
			const line = top + (root ? root.clientHeight : window.innerHeight) / 3;
			let found = items[0].id;
			for (const it of items) {
				const el = document.getElementById(it.id);
				if (el && el.getBoundingClientRect().top <= line) found = it.id;
			}
			current = found;
		};
		const onScroll = () => {
			if (!frame) frame = requestAnimationFrame(measure);
		};
		measure();
		target.addEventListener('scroll', onScroll, { passive: true });
		return () => {
			target.removeEventListener('scroll', onScroll);
			if (frame) cancelAnimationFrame(frame);
		};
	});
</script>

<nav class="rail" aria-label={label}>
	<p class="head">{label}</p>
	<ol>
		{#each items as it (it.id)}
			<li class:major={it.major}>
				<a href="#{it.id}" aria-current={current === it.id ? 'location' : undefined}>{it.label}</a>
			</li>
		{/each}
	</ol>
</nav>

<style>
	.rail {
		min-width: 0;
	}
	.head {
		margin: 0 0 var(--s-3);
		color: var(--season-ink);
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
		letter-spacing: var(--track-caps);
		text-transform: uppercase;
	}
	ol {
		display: grid;
		margin: 0;
		padding: 0;
		list-style: none;
		border-inline-start: 1px solid var(--ln);
	}
	a {
		display: flex;
		align-items: center;
		min-height: 32px; /* raw-ok: a dense desktop-only list; the rail never shows on touch phones */
		margin-inline-start: -1px;
		padding: var(--s-1) var(--s-3);
		border-inline-start: 2px solid transparent; /* raw-ok: the marker's width */
		color: var(--ink2);
		font-size: var(--t-sm);
		line-height: var(--lh-snug);
		text-decoration: none;
		transition:
			color var(--dur-1) var(--ease-out),
			border-color var(--dur-2) var(--ease-out);
	}
	.major a {
		color: var(--ink);
		font-weight: var(--w-medium);
	}
	.major:not(:first-child) {
		margin-top: var(--s-2);
	}
	a:hover {
		color: var(--ink);
	}
	a[aria-current='location'] {
		border-inline-start-color: var(--season-mark);
		color: var(--ink);
	}
	@media (pointer: coarse) {
		a {
			min-height: 44px;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		a {
			transition: none;
		}
	}
</style>
