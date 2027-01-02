<script lang="ts">
	// People on a phone: one 60px row per person (face, name, how far along, chevron) instead of a
	// card per person with every job spelled out. From 640px the full table takes over. Each row
	// is one link to the person's page, so the whole row is the target.
	import type { Snippet } from 'svelte';
	import { Avatar, EmptyState, ListRow } from '#lib/components/ui/index.js';

	let {
		rows,
		table,
		empty
	}: {
		rows: { name: string; href: string; meta: string }[];
		/** The wide table, from 640px. */
		table: Snippet;
		/** Words for no match, on a phone. */
		empty: Snippet;
	} = $props();
</script>

<div class="phone">
	{#if rows.length}
		<ul class="ui-list" aria-label="Everyone on the schedule">
			{#each rows as r (r.name)}
				<ListRow title={r.name} meta={r.meta} href={r.href}>
					{#snippet leading()}<Avatar name={r.name} size={40} />{/snippet}
				</ListRow>
			{/each}
		</ul>
	{:else}
		<EmptyState title="Nobody matches that" icon="team">
			{@render empty()}
		</EmptyState>
	{/if}
</div>
<div class="wide">
	{@render table()}
</div>

<style>
	.phone {
		border-radius: var(--r-lg);
		background: var(--sf);
		box-shadow: var(--e-1);
		overflow: hidden;
	}
	.wide {
		display: none;
	}
	@media (min-width: 640px) {
		.phone {
			display: none;
		}
		.wide {
			display: block;
		}
	}
</style>
