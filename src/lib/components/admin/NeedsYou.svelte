<script lang="ts">
	// The overview's first card: what is waiting on a coordinator, most urgent first, each row
	// one link to the place that settles it. Nothing waiting is a calm "All clear".
	import type { QueueItem } from '#lib/admin-queue.js';
	import { Card, ListRow } from '#lib/components/ui/index.js';
	import Icon from '../Icon.svelte';

	let { items, class: extra = '' }: { items: QueueItem[]; class?: string } = $props();
</script>

<Card
	class={extra}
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
						<span class="icon"><Icon name={q.icon} size={20} /></span>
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
	/* Two or three across when there is room, one per row on a phone. */
	.queue {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 340px), 1fr));
	}
	.icon {
		display: grid;
		place-items: center;
		width: 40px;
		height: 40px;
		border-radius: var(--r-pill);
		background: var(--accbg);
		color: var(--acc);
	}
</style>
