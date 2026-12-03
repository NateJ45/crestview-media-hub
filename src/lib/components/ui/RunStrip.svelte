<script lang="ts">
	// A run of Sundays in a row as small blocks, one per Sunday, wrapping on phones. Blocks in
	// the first year are solid, blocks in a later year hatched, named in the key, so the year
	// is never colour alone. The label says it all in words; the blocks are one image.
	import { plural } from '#lib/format.js';
	let {
		name,
		days,
		showKey = true
	}: {
		name: string;
		/** Every Sunday of the run (yyyy-MM-dd), in order. */
		days: string[];
		/** Hide the key when several strips share one. */
		showKey?: boolean;
	} = $props();

	const fmt = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
	const words = (iso: string) => `${fmt.format(new Date(`${iso}T00:00:00Z`))} ${iso.slice(0, 4)}`;
	const firstYear = $derived(days[0]?.slice(0, 4) ?? '');
	const years = $derived([...new Set(days.map((d) => d.slice(0, 4)))]);
	const perYear = $derived(
		years.map((y) => `${days.filter((d) => d.startsWith(y)).length} in ${y}`).join(', ')
	);
	const label = $derived(
		days.length
			? `${name}: ${days.length} ${days.length === 1 ? 'Sunday' : 'Sundays in a row'}, ${words(days[0])} to ${words(days.at(-1)!)}`
			: `${name}: no run`
	);
</script>

<div class="run">
	<p class="label">{label}</p>
	<div class="blocks" role="img" aria-label="{plural(days.length, 'Sunday')}: {perYear}">
		{#each days as d, i (d)}
			<i class="b" class:later={d.slice(0, 4) !== firstYear} style:--i={Math.min(i, 60)}></i>
		{/each}
	</div>
	{#if showKey && years.length > 1}
		<p class="key" aria-hidden="true">
			{#each years as y (y)}
				<span><i class="b" class:later={y !== firstYear}></i>{y}</span>
			{/each}
		</p>
	{/if}
</div>

<style>
	.run {
		min-width: 0;
	}
	.label {
		margin: 0 0 var(--s-2);
		color: var(--ink);
		font-weight: var(--w-semi);
		font-variant-numeric: tabular-nums;
	}
	.blocks {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-1);
	}
	.b {
		display: inline-block;
		width: 9px;
		height: 16px;
		border-radius: var(--r-hair);
		background: var(--sky);
	}
	.b.later {
		background: repeating-linear-gradient(
			135deg,
			var(--sky) 0 2px,
			color-mix(in srgb, var(--sky) 30%, var(--sf)) 2px 4px
		);
		box-shadow: inset 0 0 0 1px var(--sky); /* raw-ok: ring in the --sky colour */
	}
	.key {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2) var(--s-4);
		margin: var(--s-2) 0 0;
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	.key span {
		display: inline-flex;
		align-items: center;
		gap: var(--s-2);
	}
	@media (prefers-reduced-motion: no-preference) {
		.blocks .b {
			animation: run-in var(--dur-2) var(--ease-out) both;
			animation-delay: calc(var(--i) * 3ms);
		}
	}
	@keyframes run-in {
		from {
			opacity: 0;
			transform: translateY(3px);
		}
	}
</style>
