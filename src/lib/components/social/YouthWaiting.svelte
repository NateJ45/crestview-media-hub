<script lang="ts">
	// The approver's "Waiting for a check" list at the top of the youth board: the cards a
	// creator has asked for a look at, each a link to its post card (first names only), and the
	// link to edit the youth lists.
	import { Button, Card, ListRow } from '#lib/components/ui/index.js';

	let { items }: { items: { id: string; title: string; by: string }[] } = $props();
</script>

<div class="yw">
	{#if items.length}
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
	{/if}
	<div>
		<Button href="/admin/content/social" variant="quiet" size="sm" icon="edit">
			Edit the youth lists
		</Button>
	</div>
</div>

<style>
	.yw {
		display: grid;
		gap: var(--s-2);
		margin-bottom: var(--s-4);
	}
</style>
