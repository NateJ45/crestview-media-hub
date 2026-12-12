<script lang="ts">
	// The Worship page's week as the running order of a programme (public lift step 11,
	// 2026-12-12): ruled rows, the time or the moment on the left, what happens beside it and, for a
	// Sunday service, its room on the right. A row that names a service takes its time and room
	// from the rota (page data `sunday`), so nothing typed here goes stale; one whose service is not
	// on the rota is left out. Type only, no numbers, no pictures. Patterns from Details: a
	// schedule of ruled rows with the time first (Offforum), numbered ruled stages (Studio X).
	// DESIGN.md "Worship programme page".
	import { page } from '$app/state';
	import { orderLines } from '#lib/blocks/programme.js';
	import type { RunningOrderBlock } from '#lib/blocks/types.js';
	import { thisSunday as fallbackSunday } from '#lib/content/hub.js';
	import InlineText from './InlineText.svelte';

	let { block }: { block: RunningOrderBlock } = $props();
	const headId = $derived(`${block.id}-h`);
	const services = $derived((page.data.sunday ?? fallbackSunday).services);
	const lines = $derived(orderLines(block.items, services));
</script>

{#if lines.length}
	<section class="ro" id={block.id} aria-labelledby={headId}>
		<div class="top">
			{#if block.eyebrow}<p class="eyebrow">{block.eyebrow}</p>{/if}
			<h2 class="pub-display-2" id={headId}>{block.title}</h2>
			{#if block.lede}<p class="lede"><InlineText text={block.lede} /></p>{/if}
		</div>
		<ol class="rows">
			{#each lines as l, i (i)}
				<li class="row">
					<span class="when">{l.when}</span>
					<div class="body">
						<h3>{l.title}</h3>
						{#if l.text}<p>{l.text}</p>{/if}
					</div>
					{#if l.room}<span class="room">{l.room}</span>{/if}
				</li>
			{/each}
		</ol>
		{#if block.note}<p class="note"><InlineText text={block.note} /></p>{/if}
	</section>
{/if}

<style>
	.ro {
		padding-block: var(--pub-section);
		scroll-margin-top: var(--pub-anchor);
		display: grid;
		gap: var(--pub-stack-2);
		color: var(--pub-ink);
		min-width: 0;
	}
	.top {
		display: grid;
		gap: var(--pub-stack-1);
		max-width: 48rem;
		min-width: 0;
	}
	.top h2 {
		margin: 0;
		overflow-wrap: break-word;
	}
	.eyebrow {
		margin: 0;
		color: var(--pub-quiet);
	}
	.lede {
		margin: 0;
		font-size: var(--pub-lede);
		line-height: var(--lh-body);
		color: var(--ink2);
	}
	.rows {
		list-style: none;
		margin: 0;
		padding: 0;
		border-top: var(--ring-w-2) solid var(--pub-ink);
		min-width: 0;
	}
	.row {
		display: grid;
		gap: var(--s-2);
		padding-block: var(--s-4);
		border-bottom: var(--ring-w-1) solid var(--pub-rule);
		min-width: 0;
	}
	.when {
		font-size: var(--t-lg);
		font-weight: var(--w-medium);
		letter-spacing: var(--track-head);
		color: var(--worship);
		font-variant-numeric: tabular-nums;
	}
	h3 {
		margin: 0;
		font-size: var(--t-xl);
		font-weight: var(--w-medium);
		line-height: var(--lh-tight);
		letter-spacing: var(--track-head);
		text-wrap: balance;
	}
	.body {
		display: grid;
		gap: var(--s-1);
		min-width: 0;
	}
	.body p {
		margin: 0;
		max-width: 34rem;
		line-height: var(--lh-body);
		color: var(--ink2);
	}
	.room {
		font-size: var(--t-sm);
		color: var(--pub-quiet);
	}
	.note {
		margin: 0;
		max-width: 34rem;
		color: var(--ink2);
		line-height: var(--lh-body);
	}

	@media (min-width: 720px) {
		.row {
			grid-template-columns: minmax(0, 11rem) minmax(0, 1fr) minmax(0, 11rem);
			column-gap: var(--pub-grid-gap);
			align-items: baseline;
		}
		.room {
			text-align: end;
		}
	}
</style>
