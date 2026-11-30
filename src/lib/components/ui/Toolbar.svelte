<script lang="ts">
	// The strip above a table or list: the primary action on the left, a search Field in the
	// middle, filters and a Segmented control on the right (the `end` snippet). Below 640px the
	// `end` controls fold behind one worded "Filter" button (a disclosure, closed by default),
	// so the strip stays one or two lines: action, search, Filter.
	import type { Snippet } from 'svelte';
	import Icon from '../Icon.svelte';

	let {
		start,
		search,
		end,
		label,
		tour
	}: {
		/** A `data-tour` key (#lib/tours). */
		tour?: string;
		start?: Snippet;
		search?: Snippet;
		end?: Snippet;
		/** Spoken name of the group of controls, e.g. "Filter people". */
		label?: string;
	} = $props();

	const uid = $props.id();
	let filtersOpen = $state(false);
</script>

<div class="tb" role="group" aria-label={label} data-tour={tour}>
	{#if start}<div class="start">{@render start()}</div>{/if}
	{#if search}<div class="mid">{@render search()}</div>{/if}
	{#if end}
		<button
			type="button"
			class="fbtn"
			aria-expanded={filtersOpen}
			aria-controls="tb-end-{uid}"
			onclick={() => (filtersOpen = !filtersOpen)}
		>
			<Icon name="list" size={18} stroke={2.2} />
			<span>Filter</span>
		</button>
		<div class="end" class:open={filtersOpen} id="tb-end-{uid}">{@render end()}</div>
	{/if}
</div>

<style>
	.tb {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-end;
		gap: var(--s-3) var(--s-4);
		min-width: 0;
	}
	.start,
	.end {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-3);
		min-width: 0;
	}
	.mid {
		flex: 1 1 16rem;
		min-width: 0;
	}
	.end {
		margin-left: auto;
	}
	.fbtn {
		display: none;
		align-items: center;
		gap: 6px;
		min-height: var(--btn-h);
		padding: 0 var(--s-4);
		border: 0;
		border-radius: var(--r-btn);
		background: var(--sf);
		color: var(--acc);
		box-shadow: inset 0 0 0 2px var(--ln2);
		font: inherit;
		font-size: var(--t-base);
		font-weight: 700;
		cursor: pointer;
	}
	.fbtn[aria-expanded='true'] {
		box-shadow: inset 0 0 0 2px var(--acc);
	}
	@media (max-width: 639px) {
		.tb {
			align-items: center;
		}
		.start {
			flex: 1 1 100%;
			margin-left: 0;
		}
		.start > :global(*) {
			flex: 1 1 auto;
		}
		.mid {
			flex: 1 1 8rem;
		}
		.fbtn {
			display: inline-flex;
		}
		.end {
			display: none;
			flex: 1 1 100%;
			margin-left: 0;
		}
		.end.open {
			display: flex;
		}
	}
</style>
