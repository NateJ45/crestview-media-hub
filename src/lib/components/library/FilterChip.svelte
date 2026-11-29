<script lang="ts">
	// A filter as a link with one selected state (tinted fill, solid ring, tick).
	import Icon from '../Icon.svelte';

	let {
		label,
		href,
		selected = false
	}: { label: string; href: string; selected?: boolean } = $props();
</script>

<a {href} class="chip" aria-current={selected ? 'true' : undefined} data-sveltekit-reset="false">
	{#if selected}<Icon name="check" size={16} stroke={2.6} />{/if}
	{label}
</a>

<style>
	.chip {
		flex: none;
		display: inline-flex;
		align-items: center;
		gap: var(--s-2);
		min-height: var(--btn-h);
		padding: 0 var(--s-3);
		border-radius: var(--r-pill);
		background: var(--sf);
		box-shadow: inset 0 0 0 1.5px var(--ln2);
		color: var(--ink);
		font-size: var(--t-sm);
		font-weight: 650;
		white-space: nowrap;
		text-decoration: none;
		transition:
			background-color var(--dur-1) var(--press),
			box-shadow var(--dur-1) var(--press);
	}
	.chip[aria-current='true'] {
		background: var(--accbg);
		box-shadow: inset 0 0 0 2px var(--acc);
	}
	.chip:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 2px;
	}
</style>
