<script lang="ts">
	// The Creative Today's "Sheet and hub" card (docs/REFERENCE.md "Creative rota in the hub"): the
	// pull's last comparison of the Sheet's Creative columns with the hub's tables, in calm words.
	// Shows only; never a write. Leaders of Creative only (the page checks).
	import Card from '#lib/components/ui/Card.svelte';

	interface Props {
		overlap: {
			total: number;
			hub: boolean;
			back: boolean;
			lines: { what: string; sheet: string; hub: string }[];
		};
	}
	let { overlap }: Props = $props();
</script>

<!-- The Sheet and hub comparison (docs/REFERENCE.md "Creative rota in the hub"): calm words. -->
<Card class="s-12" title="Sheet and hub" figure={String(overlap.total)}>
	<p class="lede">
		{#if overlap.hub}
			The Sheet's old Photo and Video columns differ from the hub in {overlap.total}
			{overlap.total === 1 ? 'place' : 'places'}. The hub's copy is the one in use; nothing needs
			doing unless the hub's looks wrong.
		{:else if overlap.back}
			The hub kept the Creative rota until it was switched back to the Sheet.
			{overlap.total === 1 ? 'This place differs' : `These ${overlap.total} places differ`} from the Sheet;
			copy any the Sheet still needs into it.
		{:else}
			The hub's copy of the Creative rota differs from the Sheet in {overlap.total}
			{overlap.total === 1 ? 'place' : 'places'}. It catches up at the next check.
		{/if}
	</p>
	<ul class="diffs">
		{#each overlap.lines as l (l.what)}
			<li><span>{l.what}</span><span>Sheet: {l.sheet}</span><span>Hub: {l.hub}</span></li>
		{/each}
	</ul>
</Card>

<style>
	.lede {
		margin: 0 0 var(--s-3);
		color: var(--ink2);
	}
	.diffs {
		display: grid;
		gap: var(--s-2);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.diffs li {
		display: grid;
		grid-template-columns: minmax(0, 2fr) minmax(0, 1fr) minmax(0, 1fr);
		gap: var(--s-3);
		font-size: var(--t-sm);
	}
	@media (max-width: 639.98px) {
		.diffs li {
			grid-template-columns: minmax(0, 1fr);
			gap: var(--s-1);
		}
	}
</style>
