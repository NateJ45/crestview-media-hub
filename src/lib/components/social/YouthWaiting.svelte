<script lang="ts">
	// The approver's "Waiting for a check" list at the top of the youth board: the cards a
	// creator has asked for a look at, each a link to its post card (first names only). The
	// youth lists are edited from the page header's More menu, like every other edit link.
	import { Card, ListRow } from '#lib/components/ui/index.js';

	let { items }: { items: { id: string; title: string; by: string }[] } = $props();
</script>

{#if items.length}
	<div class="yw">
		<Card
			title="Waiting for a check"
			titleId="youth-waiting"
			sem="youth-waiting"
			figure={items.length}
		>
			<ul class="ui-list" aria-labelledby="youth-waiting">
				{#each items as i (i.id)}
					<ListRow
						title={i.title}
						href="/my/social/{i.id}"
						meta={i.by ? `Asked by ${i.by}` : 'Asked for a check'}
					/>
				{/each}
			</ul>
		</Card>
	</div>
{/if}

<style>
	.yw {
		display: grid;
		margin-bottom: var(--s-4);
	}
</style>
