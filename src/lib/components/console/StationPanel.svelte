<script lang="ts">
	// One station on the bridge view of This Sunday (docs/DESIGN.md "Console feel"): a panel in the
	// job's colour with the job's name, who is on it (first names, as the page always showed),
	// a labelled lamp (Confirmed, Not yet, Needed) and, on the viewer's own station, their checklist
	// as a segmented gauge. Colour sits beside words everywhere; "Not yet" is calm, never red.
	import Avatar from '../ui/Avatar.svelte';
	import Icon from '../Icon.svelte';
	import SegMeter from '../ui/SegMeter.svelte';
	import { STATION_WORDS, stationState } from '#lib/console.js';
	import type { JobTone } from '#lib/team.js';

	let {
		role,
		tone,
		name,
		needed,
		confirmed,
		you = false,
		gauge = null,
		lit = false,
		href,
		n = 0
	}: {
		role: string;
		tone: JobTone;
		name: string;
		needed: boolean;
		confirmed: boolean;
		you?: boolean;
		/** Your checklist for this Sunday, only ever on your own station. */
		gauge?: { value: number; max: number } | null;
		/** The lamp just changed because the rota did: it glows once. */
		lit?: boolean;
		/** Where "Open my checklist" goes, on your own station. */
		href?: string;
		/** Its place in the board, for the 40ms settle stagger. */
		n?: number;
	} = $props();

	const state = $derived(stationState({ needed, confirmed }));
	const words = $derived(STATION_WORDS[state]);
	const ready = $derived(!!gauge && gauge.value >= gauge.max);
</script>

<li
	class="st"
	class:you
	class:lit
	data-state={state}
	style:--jobc="var(--{tone}solid)"
	style:--jobink="var(--{tone})"
	style:--jobbg="var(--{tone}bg)"
	style:--n={Math.min(n, 8)}
>
	<div class="bay">
		<span class="job">{role}</span>
		{#if you}<span class="yours">Yours</span>{/if}
		<span class="lamp"><i class="bulb" aria-hidden="true"></i>{words}</span>
	</div>
	<div class="who">
		<Avatar name={needed ? '?' : name} size={40} />
		<span class="nm">{needed ? 'Someone needed' : you ? `You (${name})` : name}</span>
	</div>
	{#if you && gauge}
		<div class="gauge">
			<SegMeter
				thin
				value={gauge.value}
				max={gauge.max}
				{tone}
				label="Your checklist"
				unit="steps ticked"
			/>
			{#if ready}
				<p class="station-ready">
					<Icon name="check" size={18} stroke={2.6} />Station ready
				</p>
			{:else if href}
				<a class="open sweep" {href}>Open my checklist</a>
			{/if}
		</div>
	{/if}
</li>

<style>
	.st {
		--sweep-c: var(--jobc);
		list-style: none;
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: var(--s-3);
		padding: var(--s-3) var(--s-4) var(--s-4);
		border-radius: var(--r-md);
		background: var(--sf);
		box-shadow:
			inset 0 4px 0 var(--jobc),
			inset 0 0 0 1px var(--ln);
		/* Settles in with the page: a small rise, transform and opacity only. */
	}
	/* A tint wash from the top edge so the panel reads as the job's, in both themes. */
	.st::before {
		content: '';
		position: absolute;
		inset: 0;
		pointer-events: none;
		border-radius: inherit;
		background: linear-gradient(180deg, var(--jobbg), transparent 62%);
	}
	.st {
		position: relative;
		isolation: isolate;
	}
	.st > * {
		position: relative;
	}
	.you {
		box-shadow:
			inset 0 4px 0 var(--jobc),
			inset 0 0 0 2px var(--jobc);
	}
	.bay {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-1) var(--s-2);
		padding-top: var(--s-1);
	}
	.job {
		font-size: var(--t-sm);
		font-weight: 700;
		letter-spacing: 0.04em;
		text-transform: uppercase;
		color: var(--jobink);
	}
	.yours {
		padding: 1px 8px;
		border-radius: var(--r-pill);
		background: var(--jobink);
		color: var(--sf);
		font-size: var(--t-xs);
		font-weight: 700;
	}
	.lamp {
		margin-left: auto;
		display: inline-flex;
		align-items: center;
		gap: 7px;
		font-size: var(--t-sm);
		font-weight: 600;
		color: var(--ink2);
		white-space: nowrap;
	}
	.bulb {
		width: 11px;
		height: 11px;
		border-radius: 3px;
		box-shadow: inset 0 0 0 2px var(--ink3);
		transition:
			background-color var(--dur-2) var(--press),
			box-shadow var(--dur-2) var(--press);
	}
	[data-state='confirmed'] .lamp {
		color: var(--ok);
	}
	[data-state='confirmed'] .bulb {
		background: var(--ok);
		box-shadow: none;
	}
	[data-state='needed'] .lamp {
		color: var(--warn);
	}
	[data-state='needed'] .bulb {
		background: var(--warn);
		box-shadow: none;
	}
	.who {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		min-width: 0;
	}
	.nm {
		min-width: 0;
		overflow-wrap: anywhere;
		font-size: var(--t-md);
		font-weight: 700;
		line-height: 1.2;
	}
	.gauge {
		display: grid;
		gap: var(--s-3);
		padding-top: var(--s-3);
		border-top: 1px solid var(--ln);
	}
	.open {
		display: inline-flex;
		align-items: center;
		min-height: var(--btn-h);
		padding: 0 var(--s-3);
		border-radius: var(--r-sm);
		box-shadow: inset 0 0 0 2px var(--jobc);
		color: var(--ink);
		font-size: var(--t-sm);
		font-weight: 700;
		text-decoration: none;
		justify-self: start;
	}
	.open:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 2px;
	}
	.station-ready {
		margin: 0;
		display: inline-flex;
		align-items: center;
		gap: 6px;
		color: var(--ok);
		font-weight: 700;
		font-size: var(--t-sm);
	}
	@media (prefers-reduced-motion: no-preference) {
		.st {
			animation: settle var(--dur-3) var(--ease-out) both;
			animation-delay: calc(var(--n, 0) * 40ms);
		}
		.lit .bulb {
			animation: glow 560ms var(--ease-out) 1;
		}
	}
	@keyframes settle {
		from {
			opacity: 0;
			transform: translateY(8px);
		}
	}
	@keyframes glow {
		35% {
			box-shadow: 0 0 0 6px color-mix(in srgb, currentColor 30%, transparent);
		}
	}
</style>
