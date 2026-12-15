<script lang="ts">
	// One person who could take your job, on the swap page: their face, first name and level in
	// a fixed left column, and what they could give in return in the column beside it (the
	// caller's form of aligned choice tiles, or one quiet line). Every row shares the same two
	// columns, so names and choices line up down the card; on a phone the choices drop under
	// the name. DESIGN.md "Swap a Sunday".
	import type { Snippet } from 'svelte';
	import { Avatar, TrainingChip } from '#lib/components/ui/index.js';

	let { name, level, children }: { name: string; level: string; children: Snippet } = $props();
</script>

<li class="partner">
	<span class="who">
		<Avatar {name} size={40} />
		<span class="nm">
			<strong>{name}</strong>
			<TrainingChip level={level === 'Trained' ? 'trained' : 'learning'} short />
		</span>
	</span>
	<div class="give">{@render children()}</div>
</li>

<style>
	.partner {
		display: grid;
		gap: var(--s-3);
		padding: var(--s-4) var(--card-pad);
		border-bottom: 1px solid var(--ln);
		min-width: 0;
	}
	.who {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		min-width: 0;
	}
	.nm {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-1) var(--s-2);
		min-width: 0;
	}
	.give {
		min-width: 0;
	}
	/* One bold per row (the name): the "You take one of..." label is plain. */
	.give :global(legend) {
		font-weight: var(--w-regular);
		color: var(--ink2);
	}
	@media (min-width: 720px) {
		.partner {
			grid-template-columns: 11rem minmax(0, 1fr);
			align-items: start;
		}
		.who {
			min-height: var(--btn-h);
		}
		.nm {
			flex-direction: column;
			align-items: flex-start;
		}
	}
</style>
