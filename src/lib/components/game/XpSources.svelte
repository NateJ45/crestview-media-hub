<script lang="ts">
	// Where your XP came from: one row per source, each with its icon, colour and word, how it
	// earns, and your own count and points. Only ever your numbers.
	import Icon from '../Icon.svelte';
	import { XP_SOURCES, XP_SOURCE_ORDER, type XpTotals } from '#lib/xp.js';

	let { totals }: { totals: XpTotals } = $props();
	const max = $derived(Math.max(1, ...XP_SOURCE_ORDER.map((s) => totals.bySource[s].points)));
</script>

<ul class="src">
	{#each XP_SOURCE_ORDER as s (s)}
		{@const info = XP_SOURCES[s]}
		{@const t = totals.bySource[s]}
		<li style:--h="var(--g-{info.hue})">
			<span class="ic" aria-hidden="true"><Icon name={info.icon as never} size={18} /></span>
			<span class="tx">
				<strong>{info.label}</strong>
				<span class="how">{info.how}</span>
				<span class="bar" aria-hidden="true">
					<i style:transform="scaleX({t.points / max})"></i>
				</span>
			</span>
			<span class="n">
				<strong>{t.points}</strong> XP
				<small>{t.count} {t.count === 1 ? 'time' : 'times'}</small>
			</span>
		</li>
	{/each}
</ul>

<style>
	.src {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 19rem), 1fr));
		gap: var(--s-3);
	}
	li {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		padding: var(--s-3);
		border-radius: var(--r-sm);
		background: var(--sf2);
	}
	.ic {
		flex-shrink: 0;
		display: grid;
		place-items: center;
		width: 36px;
		height: 36px;
		border-radius: var(--r-pill);
		background: color-mix(in srgb, var(--h) 16%, var(--sf));
		color: var(--h);
	}
	.tx {
		flex: 1;
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 2px;
		line-height: 1.25;
	}
	.how {
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	.bar {
		display: block;
		height: 4px;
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
	.n {
		flex-shrink: 0;
		display: flex;
		flex-direction: column;
		align-items: flex-end;
		font-variant-numeric: tabular-nums;
		line-height: 1.2;
	}
	.n small {
		color: var(--ink2);
		font-size: var(--t-xs);
	}
	@media (prefers-reduced-motion: reduce) {
		.bar i {
			transition: none;
		}
	}
</style>
