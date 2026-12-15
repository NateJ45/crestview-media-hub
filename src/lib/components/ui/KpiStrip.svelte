<script lang="ts">
	// The headline numbers of a dashboard as one band: a single card split by hairlines,
	// each figure with its label, an optional hint and a link (Monarch's summary band, see
	// DESIGN.md "KPI strip"). Two across on phones, all in one row from 900px.
	// The dot rule (one for every KPI strip and StatTile, `kpiDot`): a dot means "worth a look"
	// and is always amber; `warn` and `bad` draw it, every other tone draws nothing. Never a
	// green "fine" dot, a red one or a decorative colour: the label carries the meaning.
	import { countUp } from '#lib/motion.js';
	import IconTile from './IconTile.svelte';
	import { kpiDot, type KpiTone } from './kpi-dot.js';
	type Item = {
		label: string;
		value: string | number;
		hint?: string;
		tone?: KpiTone;
		href?: string;
		/** A key in #lib/semantics.ts: an icon tile beside the label. */
		sem?: string;
		/** Not available yet: a dash that says so, never a bare 0. */
		pending?: boolean;
	};

	let {
		items,
		label,
		class: extra = '',
		tour
	}: { items: Item[]; label: string; class?: string; tour?: string } = $props();
</script>

<section class="kpis {extra}" aria-label={label} style:--n={items.length} data-tour={tour}>
	<ul>
		{#each items as k, i (k.label)}
			{@const d = kpiDot(k.tone)}
			<li style:--k={Math.min(i, 6)}>
				<svelte:element
					this={k.href ? 'a' : 'div'}
					href={k.href}
					class="kpi"
					class:link={!!k.href}
					class:stack={!k.pending && String(k.value).length > 6}
				>
					{#if k.pending}
						<span class="value readout pending" role="img" aria-label="Not available yet">
							&ndash;
						</span>
					{:else}
						<span class="value readout" use:countUp>{k.value}</span>
					{/if}
					<span class="label">
						{#if k.sem}<IconTile sem={k.sem} size="sm" />{/if}
						{#if d}<span class="dot" style:background={d} aria-hidden="true"></span>{/if}
						{k.label}
					</span>
					{#if k.hint}<span class="hint">{k.hint}</span>{/if}
				</svelte:element>
			</li>
		{/each}
	</ul>
</section>

<style>
	.kpis {
		min-width: 0;
		border-radius: var(--r-lg);
		box-shadow: var(--e-1);
		background: var(--sf);
		overflow: hidden;
	}
	ul {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		/* The hairlines are the 1px gaps showing the line colour behind the cells. */
		gap: 1px;
		background: var(--ln);
	}
	/* An odd one out on a two-across phone row takes the whole row, never a blank cell. */
	@media (max-width: 1023.98px) {
		li:last-child:nth-child(odd) {
			grid-column: 1 / -1;
		}
	}
	@media (min-width: 1024px) {
		ul {
			grid-template-columns: repeat(var(--n), minmax(0, 1fr));
		}
	}
	li {
		display: flex;
		background: var(--sf);
	}
	/* Dashboards build in (DESIGN.md): on the first visit the cells rise one after another once
	   the strip has started to arrive, and the numbers count up (`countUp`). */
	:global(html[data-build='in']) li > :global(*) {
		animation: kpi-in var(--build-rise) var(--ease-out) backwards;
		animation-delay: calc(var(--bd, 0ms) + var(--build-data) * 0.5 + var(--k) * 50ms);
	}
	@keyframes kpi-in {
		from {
			opacity: 0;
			transform: translateY(8px);
		}
	}
	.kpi {
		flex: 1;
		display: flex;
		flex-direction: column;
		gap: var(--s-h);
		min-width: 0;
		padding: var(--s-4) var(--s-5) var(--s-5);
		color: var(--ink);
		text-decoration: none;
	}
	.link {
		transition: background-color var(--dur-2) var(--press);
	}
	@media (hover: hover) {
		.link:hover {
			background: var(--sf2);
		}
	}
	.link:active {
		background: var(--sf2);
	}
	@media (max-width: 639.98px) {
		.kpi {
			padding: var(--s-3) var(--s-4);
		}
	}
	.value {
		font-size: var(--t-2xl);
		font-weight: var(--w-bold);
		line-height: var(--lh-tight);
		letter-spacing: var(--track-head);
		font-family: var(--font-num);
		font-variant-numeric: tabular-nums;
	}
	.pending {
		color: var(--ink3);
	}
	.label {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		font-size: var(--t-base);
		font-weight: var(--w-regular);
	}
	/* Very narrow phones (under 360px): one figure per row, the number on the left of its words.
		From 360px two across, so four figures are a 2 by 2 block, not four stacked rows. */
	/* prettier-ignore */
	@media (max-width: 359px) { /* raw-ok: small-phone fix for 320 to 360px (400 for the clock row); the set starts at 480 */
		ul {
			grid-template-columns: minmax(0, 1fr);
		}
		.kpi {
			display: grid;
			grid-template-columns: minmax(3.5rem, max-content) minmax(0, 1fr);
			column-gap: var(--s-4);
			align-items: center;
			padding: var(--s-3) var(--s-5);
		}
		.value {
			grid-row: 1 / span 2;
			white-space: nowrap;
		}
		.label,
		.hint {
			grid-column: 2;
		}
		/* A long figure ("24 min 20 sec") keeps its words under it instead of squeezing them. */
		.kpi.stack {
			display: flex;
			align-items: flex-start;
		}
	}
	.dot {
		width: 10px;
		height: 10px;
		border-radius: var(--r-pill);
		flex-shrink: 0;
	}
	.hint {
		font-size: var(--t-sm);
		color: var(--ink2);
	}
</style>
