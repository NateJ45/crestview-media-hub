<script lang="ts">
	// "On this page": the h2 and h3 headings of the guide as links, the current one marked
	// with a bar and bold. Shown as a sticky rail from 1280px and as a button-and-list below.
	// One bar (the slideThumb thumb) glides from entry to entry as the reader moves through the
	// page (DESIGN.md "Contents rail follows your reading"); without script the link's own
	// border marks it. The current heading comes from heading-spy.ts via wikiUi.
	import type { DocHeading } from '#lib/editor/types.js';
	import { slideThumb } from '#lib/motion.js';
	import { wikiUi } from './wiki-ui.svelte.js';

	let { headings, onpick }: { headings: DocHeading[]; onpick?: () => void } = $props();
	const shown = $derived(headings.filter((h) => h.level <= 3));
</script>

{#if shown.length}
	<nav
		aria-label="On this page"
		use:slideThumb={{ value: wikiUi.activeHeading, selected: 'a[aria-current]' }}
	>
		<span class="bar" data-thumb aria-hidden="true"></span>
		<ul>
			{#each shown as h (h.id)}
				{@const on = wikiUi.activeHeading === h.id}
				<li class:sub={h.level === 3}>
					<a href="#{h.id}" class:on aria-current={on ? 'location' : undefined} onclick={onpick}>
						{h.text}
					</a>
				</li>
			{/each}
		</ul>
	</nav>
{/if}

<style>
	nav {
		position: relative;
	}
	.bar {
		position: absolute;
		top: 0;
		left: 0;
		z-index: 1;
		opacity: 0;
		pointer-events: none;
		transform-origin: 0 0;
	}
	.bar::before {
		content: '';
		position: absolute;
		inset: 0 auto 0 0;
		width: 4px;
		background: var(--sky);
	}
	ul {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
	}
	a {
		display: block;
		padding: var(--s-2) var(--s-3) var(--s-2) var(--s-4);
		min-height: var(--tap);
		border-left: 4px solid var(--ln);
		color: var(--ink2);
		font-size: var(--t-sm);
		line-height: var(--lh-snug);
		font-weight: var(--w-semi);
		text-decoration: none;
		overflow-wrap: anywhere;
		transition:
			color var(--dur-1) var(--press),
			background-color var(--dur-1) var(--press),
			border-color var(--dur-1) var(--press);
	}
	.sub a {
		padding-left: var(--s-8);
		font-weight: var(--w-medium);
	}
	a:hover {
		color: var(--acc);
		background: var(--sf2);
	}
	nav:not([data-thumbed]) a.on {
		border-left-color: var(--sky);
	}
	a.on {
		color: var(--ink);
		font-weight: var(--w-bold);
	}
	a:focus-visible {
		outline: 3px solid var(--sky);
		outline-offset: -3px;
	}
</style>
