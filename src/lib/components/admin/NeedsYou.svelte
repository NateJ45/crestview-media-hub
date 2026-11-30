<script lang="ts">
	// The overview's first card: what is waiting on a coordinator, most urgent first, each row
	// one link to the place that settles it. Nothing waiting is a calm "All clear".
	import type { QueueItem } from '#lib/admin-queue.js';
	import { Card, IconTile, ListRow } from '#lib/components/ui/index.js';
	import Icon from '../Icon.svelte';

	let { items, class: extra = '' }: { items: QueueItem[]; class?: string } = $props();
</script>

<Card
	tour="needs-you"
	class={extra}
	sem="needs"
	title="Needs you"
	titleId="queue"
	figure={items.length ? `${items.length} ${items.length === 1 ? 'thing' : 'things'}` : undefined}
	figureTone="warn"
	pad="flush"
>
	{#if items.length === 0}
		<p class="calm">
			<Icon name="check" size={24} />
			<strong>All clear</strong>
			<span>Every job for the next eight weeks has a name, and nobody is waiting on you.</span>
		</p>
	{:else}
		<ul class="ui-list queue" aria-labelledby="queue">
			{#each items as q, i (q.key)}
				<ListRow title={q.title} meta={q.detail} href={q.href} current={i === 0}>
					{#snippet leading()}
						<IconTile sem="need-{q.key}" />
					{/snippet}
				</ListRow>
			{/each}
		</ul>
	{/if}
</Card>

<style>
	.calm {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-1) var(--s-3);
		margin: 0;
		padding: var(--s-4) var(--s-5);
		color: var(--ink2);
	}
	.calm :global(svg) {
		color: var(--ok);
	}
	/* Rows fill the card: as many across as fit, every row the same height, and the last row's
		rows stretch to take the spare width (no empty cell). One per row on a phone. A title wraps to
		two lines at most. Hairlines are the 1px gap showing the rail colour. */
	.queue {
		flex-direction: row;
		flex-wrap: wrap;
		gap: 1px;
		background: var(--ln);
	}
	.queue > :global(li) {
		flex: 1 1 22rem;
		display: flex;
		min-width: 0;
		background: var(--sf);
		border-top: 0;
	}
	.queue > :global(li > .row) {
		flex: 1;
	}
	.queue :global(.title) {
		display: -webkit-box;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		overflow: hidden;
	}
</style>
