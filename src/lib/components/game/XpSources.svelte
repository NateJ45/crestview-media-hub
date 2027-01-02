<script lang="ts">
	// Where your XP came from: one line per source that has paid, each an icon, a name and two fixed
	// right-hand columns ("260 XP", "13 times") so every row shares one right edge; in two columns
	// where there is room, so the list is as tall as the chart beside it.
	// Sources that have not paid yet fold into a single "Not yet" line. Only your numbers.
	import Icon from '../Icon.svelte';
	import { XP_SOURCES, XP_SOURCE_ORDER, type XpTotals } from '#lib/xp.js';

	let { totals }: { totals: XpTotals } = $props();
	const rows = $derived(XP_SOURCE_ORDER.filter((s) => totals.bySource[s].count > 0));
	// Practice and thanks are never listed as "not yet": nobody is asked to play or be thanked.
	const quiet = ['practice', 'drill', 'thanks'];
	const none = $derived(
		XP_SOURCE_ORDER.filter((s) => totals.bySource[s].count === 0 && !quiet.includes(s))
	);
</script>

<div class="from">
	<ul class="src">
		{#each rows as s (s)}
			{@const info = XP_SOURCES[s]}
			{@const t = totals.bySource[s]}
			<li style:--h="var(--game-{info.hue})">
				<span class="ic" aria-hidden="true"><Icon name={info.icon as never} size={16} /></span>
				<span class="nm">{info.label}</span>
				<strong class="pt">{t.points} XP</strong>
				<span class="ct">{t.count} {t.count === 1 ? 'time' : 'times'}</span>
			</li>
		{/each}
	</ul>
</div>
{#if none.length}
	<p class="not">Not yet: {none.map((s) => XP_SOURCES[s].label).join(', ')}.</p>
{/if}

<style>
	.from {
		container: from / inline-size;
	}
	.src {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: var(--s-1) var(--s-8);
	}
	@container from (min-width: 40rem) {
		.src {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}
	li {
		display: grid;
		grid-template-columns: 28px minmax(0, 1fr) 4rem 3.8rem;
		align-items: center;
		gap: var(--s-2);
		min-height: 32px;
		font-size: var(--t-sm);
	}
	.ic {
		display: grid;
		place-items: center;
		width: 28px;
		height: 28px;
		border-radius: var(--r-pill);
		background: color-mix(in srgb, var(--h) 16%, var(--sf));
		color: var(--h);
	}
	.nm {
		line-height: var(--lh-head);
		overflow-wrap: anywhere;
	}
	.pt {
		text-align: right;
		font-variant-numeric: tabular-nums;
		white-space: nowrap;
	}
	.ct {
		text-align: right;
		color: var(--ink2);
		font-size: var(--t-xs);
		font-variant-numeric: tabular-nums;
		white-space: nowrap;
	}
	.not {
		margin: var(--s-2) 0 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
</style>
