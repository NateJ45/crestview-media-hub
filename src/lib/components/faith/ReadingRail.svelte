<script lang="ts">
	// The prayer reader's contents rail (DESIGN.md "Prayer reader"): the reading's parts as quiet
	// links beside the column from 1024px, the one in view marked with the season's colour. It only
	// moves the reader; nothing is stored. Anchor jumps glide unless motion is reduced (the page's
	// own scroll-behavior), and the marker changes colour only, so nothing shifts.
	// A `fold` entry (the opening sentences' other seasons) is one button row that opens its links
	// in place; it shows as current while the part in view is inside it and it is shut.
	import Icon from '#lib/components/Icon.svelte';
	import { expand } from '#lib/motion.js';
	import type { RailItem } from '#lib/faith/liturgy.js';

	let {
		items,
		label = 'In this reading',
		root = null
	}: {
		items: readonly RailItem[];
		label?: string;
		/** The scrolling element, when it is not the page itself. */
		root?: HTMLElement | null;
	} = $props();

	let current = $state('');
	let open = $state<Record<string, boolean>>({});
	// Every anchor in reading order, the folded ones included.
	const flat = $derived(items.flatMap((it) => (it.fold ? it.fold : [it])));

	// The part in view is the last landmark whose top has passed the upper third of the view.
	$effect(() => {
		const items = flat;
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
			{#if it.fold}
				{@const inside = it.fold.some((f) => f.id === current)}
				<li class="fold">
					<button
						type="button"
						aria-expanded={!!open[it.id]}
						aria-controls="{it.id}-list"
						class:here={inside && !open[it.id]}
						onclick={() => (open[it.id] = !open[it.id])}
					>
						<span>{it.label}</span>
						<span class="chev" class:open={open[it.id]} aria-hidden="true">
							<Icon name="chevron" size={14} />
						</span>
					</button>
					{#if open[it.id]}
						<ol id="{it.id}-list" class="inner" transition:expand>
							{#each it.fold as f (f.id)}
								<li>
									<a href="#{f.id}" aria-current={current === f.id ? 'location' : undefined}>
										{f.label}
									</a>
								</li>
							{/each}
						</ol>
					{/if}
				</li>
			{:else}
				<li class:major={it.major}>
					<a href="#{it.id}" aria-current={current === it.id ? 'location' : undefined}>
						{it.label}
					</a>
				</li>
			{/if}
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
	a,
	.fold button {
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
	a[aria-current='location'],
	.fold button.here {
		border-inline-start-color: var(--season-mark);
		color: var(--ink);
	}
	.fold button {
		justify-content: space-between;
		gap: var(--s-2);
		width: 100%;
		border-block: 0;
		border-inline-end: 0;
		background: none;
		font: inherit;
		font-size: var(--t-sm);
		text-align: start;
		cursor: pointer;
	}
	.fold button:hover {
		color: var(--ink);
	}
	.chev {
		display: inline-flex;
		transition: transform var(--dur-2) var(--ease-out);
	}
	.chev.open {
		transform: rotate(90deg);
	}
	.inner {
		margin-inline-start: var(--s-3);
	}
	@media (pointer: coarse) {
		a,
		.fold button {
			min-height: 44px;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		a,
		.fold button,
		.chev {
			transition: none;
		}
	}
</style>
