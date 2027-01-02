<script lang="ts">
	// "Start here": somebody is on a job they are not trained for yet, so that job's path is one
	// press away from the card of the date it is for, answered (NextDate) or not (AnswerCards).
	// docs/DESIGN.md "Home, polished".
	import Icon from '../Icon.svelte';
	import type { HomeStart } from '#lib/home/home-cards.js';

	let { start }: { start: HomeStart } = $props();
</script>

<a class="start" href={start.href}>
	<span class="words"><b>Start here:</b> {start.text}</span>
	<Icon name="chevron" size={18} />
</a>

<style>
	.start {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-3);
		min-height: var(--tap);
		margin-top: var(--s-3);
		padding: var(--s-2) var(--s-3);
		border-radius: var(--r-md);
		background: color-mix(in srgb, var(--ink) 8%, transparent);
		color: var(--ink);
		font-size: var(--t-base);
		text-decoration: none;
	}
	.start:hover {
		background: color-mix(in srgb, var(--ink) 14%, transparent);
	}
	.start:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 2px;
	}
	.words {
		min-width: 0;
		overflow-wrap: anywhere;
	}
</style>
