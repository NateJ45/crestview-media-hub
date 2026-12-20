<script lang="ts">
	// A short worded choice, two to four options, one picked at a time (radio semantics:
	// arrow keys move, Tab leaves). For view switches and filters ("Upcoming | Past").
	// Labels are words; wraps onto two rows rather than shrinking the targets.
	import type { Snippet } from 'svelte';
	import { slideThumb } from '#lib/motion.js';

	type Option = { value: string; label: string };

	let {
		options,
		value = $bindable(''),
		name,
		legend,
		onchange,
		tour,
		after
	}: {
		options: Option[];
		value?: string;
		/** Radio group name; unique per page. */
		name: string;
		/** Spoken name of the group, not shown. */
		legend: string;
		onchange?: (value: string) => void;
		/** A `data-tour` key (#lib/tours). */
		tour?: string;
		/**
		 * Drawn after an option's words, inside its pill (the order page's PersonPeek). Anything
		 * pressable in it sits above the radio and must not pick the option.
		 */
		after?: Snippet<[string]>;
	} = $props();
</script>

<fieldset class="seg" data-tour={tour} use:slideThumb={{ value, selected: 'input:checked + span' }}>
	<span class="thumb" data-thumb aria-hidden="true"></span>
	<legend class="visually-hidden">{legend}</legend>
	{#each options as o (o.value)}
		<label class="opt">
			<input
				type="radio"
				{name}
				value={o.value}
				checked={value === o.value}
				onchange={() => {
					value = o.value;
					onchange?.(o.value);
				}}
			/>
			<span>
				{o.label}{#if after}{@render after(o.value)}{/if}
			</span>
		</label>
	{/each}
</fieldset>

<style>
	.seg {
		position: relative;
		isolation: isolate;
		display: inline-flex;
		flex-wrap: wrap;
		gap: var(--s-h);
		margin: 0;
		padding: var(--s-1);
		border: 0;
		min-width: 0;
		border-radius: var(--r-lg); /* a surface step, never a 13px sum (2026-12-05) */
		background: var(--sf2);
		box-shadow: var(--ring);
	}
	.opt {
		position: relative;
		display: inline-flex;
		/* On a second row (Large text at 320px) a choice fills it, so the box stays square. */
		flex: 1 0 auto;
		min-width: 0;
		max-width: 100%;
	}
	.opt input {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		margin: 0;
		opacity: 0;
		cursor: pointer;
	}
	.opt span {
		flex: 1;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		min-height: var(--btn-h);
		padding: 0 min(var(--s-4), 3.4vw); /* raw-ok: tightens on a 320px phone so three words stay on one row */
		border-radius: var(--r-sm);
		font-size: var(--t-base);
		font-weight: var(--w-semi);
		color: var(--ink2);
		text-align: center;
		transition:
			background-color var(--dur-1) var(--press),
			color var(--dur-1) var(--press);
	}
	@media (hover: hover) {
		.opt:hover input:not(:checked) + span {
			background: color-mix(in srgb, var(--sf) 60%, transparent);
		}
	}
	.opt input:checked + span {
		background: var(--sf);
		color: var(--ink);
		font-weight: var(--w-bold);
		box-shadow: /* raw-ok: layered ring and drop shadow with no matching token */
			0 0 0 1px var(--ln2),
			0 1px 2px rgba(0, 0, 0, 0.12);
	}
	/* With script the fill is one thumb that slides between the options. */
	.thumb {
		position: absolute;
		z-index: -1;
		top: 0;
		left: 0;
		transform-origin: left center;
		border-radius: var(--r-sm);
		background: var(--sf);
		box-shadow: /* raw-ok: layered ring and drop shadow with no matching token */
			0 0 0 1px var(--ln2),
			0 1px 2px rgba(0, 0, 0, 0.12);
		opacity: 0;
		pointer-events: none;
	}
	.seg:global([data-thumbed]) .opt input:checked + span {
		background: transparent;
		box-shadow: none;
	}
	.opt input:focus-visible + span {
		outline: 3px solid var(--acc);
		outline-offset: 1px;
	}
</style>
