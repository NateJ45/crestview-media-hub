<script lang="ts">
	// "On this page": the h2 and h3 headings of the guide as links, the current one marked
	// with a bar and bold. Shown as a sticky rail from 1280px and as a button-and-list below.
	import type { WikiHeading } from '#lib/wiki/types.js';
	import { wikiUi } from './wiki-ui.svelte.js';

	let { headings, onpick }: { headings: WikiHeading[]; onpick?: () => void } = $props();
	const shown = $derived(headings.filter((h) => h.level <= 3));
</script>

{#if shown.length}
	<nav aria-label="On this page">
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
	ul {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
	}
	a {
		display: block;
		padding: 8px var(--s-3) 8px var(--s-4);
		min-height: var(--tap);
		border-left: 4px solid var(--ln);
		color: var(--ink2);
		font-size: var(--t-sm);
		line-height: 1.35;
		font-weight: 600;
		text-decoration: none;
		overflow-wrap: anywhere;
		transition:
			color var(--dur-1) var(--press),
			background-color var(--dur-1) var(--press),
			border-color var(--dur-1) var(--press);
	}
	.sub a {
		padding-left: var(--s-8);
		font-weight: 500;
	}
	a:hover {
		color: var(--acc);
		background: var(--sf2);
	}
	a.on {
		border-left-color: var(--sky);
		color: var(--ink);
		font-weight: 700;
	}
	a:focus-visible {
		outline: 3px solid var(--sky);
		outline-offset: -3px;
	}
</style>
