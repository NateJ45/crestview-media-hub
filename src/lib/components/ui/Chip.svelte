<script lang="ts">
	// The one filter chip: an icon where the thing has one, the words, a count where useful, and
	// one selected state (tinted fill, solid ring, tick in place of the icon). A button (`onclick`,
	// `aria-pressed`) or a link (`href`, `aria-current`). Put chips in a `ChipRow`.
	// docs/DESIGN.md "Chips and filters".
	import Icon from '../Icon.svelte';
	import type { ComponentProps } from 'svelte';
	type IconName = ComponentProps<typeof Icon>['name'];

	let {
		label,
		selected = false,
		icon,
		count,
		tone = 'acc',
		href,
		onclick,
		replace = false,
		tour
	}: {
		/** A `data-tour` key (#lib/tours). */
		tour?: string;
		label: string;
		selected?: boolean;
		icon?: IconName;
		count?: number;
		/** A token stem (`acc`, `sound`...): its `--<tone>` ink and `--<tone>bg` tint. */
		tone?: string;
		href?: string;
		onclick?: (e: MouseEvent) => void;
		/** For links that change a query string: keep scroll and history. */
		replace?: boolean;
	} = $props();
</script>

{#snippet inner()}
	<span class="ic" aria-hidden="true">
		{#if selected}<Icon name="check" size={16} stroke={2.6} />{:else if icon}<Icon
				name={icon}
				size={16}
				stroke={2.2}
			/>{/if}
	</span>
	<span class="lb">{label}</span>
	{#if count !== undefined}<span class="n">{count}</span>{/if}
{/snippet}

{#if href}
	<a
		{href}
		class="chip"
		data-tour={tour}
		aria-current={selected ? 'true' : undefined}
		data-sveltekit-reset="false"
		data-sveltekit-replacestate={replace ? '' : undefined}
		style:--c="var(--{tone})"
		style:--bg="var(--{tone}bg)"
	>
		{@render inner()}
	</a>
{:else}
	<button
		type="button"
		class="chip"
		data-tour={tour}
		aria-pressed={selected}
		{onclick}
		style:--c="var(--{tone})"
		style:--bg="var(--{tone}bg)"
	>
		{@render inner()}
	</button>
{/if}

<style>
	.chip {
		flex: none;
		display: inline-flex;
		align-items: center;
		gap: var(--s-2);
		min-height: var(--btn-h);
		padding: 0 var(--s-3);
		border: 0;
		border-radius: var(--r-pill);
		background: var(--sf);
		box-shadow: var(--ring-firm);
		color: var(--ink);
		font: inherit;
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		white-space: nowrap;
		text-decoration: none;
		cursor: pointer;
		transition:
			background-color var(--dur-1) var(--press),
			box-shadow var(--dur-1) var(--press),
			color var(--dur-1) var(--press);
	}
	.ic {
		display: inline-flex;
		color: var(--c);
	}
	.ic:empty {
		display: none;
	}
	.n {
		min-width: 1.25em;
		padding: 1px var(--s-1h);
		border-radius: var(--r-pill);
		background: var(--sf2);
		color: var(--ink2);
		font-size: var(--t-xs);
		font-weight: var(--w-bold);
		text-align: center;
		font-family: var(--font-num);
		font-variant-numeric: tabular-nums;
	}
	@media (hover: hover) {
		.chip:hover {
			box-shadow: inset 0 0 0 1.5px var(--c); /* raw-ok: ring in the --c colour */
		}
	}
	.chip[aria-pressed='true'],
	.chip[aria-current='true'] {
		background: var(--bg);
		box-shadow: inset 0 0 0 2px var(--c); /* raw-ok: ring in the --c colour */
	}
	.chip[aria-pressed='true'] .n,
	.chip[aria-current='true'] .n {
		background: color-mix(in srgb, var(--c) 16%, transparent);
		color: var(--ink);
	}
	.chip:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 2px;
	}
	.chip:active {
		transform: scale(0.97);
	}
	@media (prefers-reduced-motion: reduce) {
		.chip:active {
			transform: none;
		}
	}
</style>
