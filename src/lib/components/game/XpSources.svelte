<script lang="ts">
	// Where your XP came from: one line per source that has paid, each an icon, a name, a bar and
	// two fixed right-hand columns ("260 XP", "13 times") so every row shares one right edge.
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
	const max = $derived(Math.max(1, ...rows.map((s) => totals.bySource[s].points)));
</script>

<ul class="src">
	{#each rows as s (s)}
		{@const info = XP_SOURCES[s]}
		{@const t = totals.bySource[s]}
		<li style:--h="var(--game-{info.hue})">
			<span class="ic" aria-hidden="true"><Icon name={info.icon as never} size={16} /></span>
			<span class="nm">{info.label}</span>
			<span class="bar" aria-hidden="true"><i style:transform="scaleX({t.points / max})"></i></span>
			<strong class="pt">{t.points} XP</strong>
			<span class="ct">{t.count} {t.count === 1 ? 'time' : 'times'}</span>
		</li>
	{/each}
</ul>
{#if none.length}
	<p class="not">Not yet: {none.map((s) => XP_SOURCES[s].label).join(', ')}.</p>
{/if}

<style>
	.src {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: var(--s-1);
	}
	li {
		display: grid;
		grid-template-columns: 28px minmax(0, 1.4fr) minmax(2rem, 1fr) 4.5rem 4.5rem;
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
	.bar {
		height: 6px;
		border-radius: var(--r-pill);
		background: var(--ln);
		overflow: hidden;
	}
	.bar i {
		display: block;
		height: 100%;
		background: var(--h);
		transform-origin: left center;
		transition: transform var(--dur-3) var(--ease-out);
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
	@media (max-width: 479.98px) {
		li {
			grid-template-columns: 28px minmax(0, 1fr) 4rem 3.8rem;
		}
		.bar {
			display: none;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.bar i {
			transition: none;
		}
	}
</style>
