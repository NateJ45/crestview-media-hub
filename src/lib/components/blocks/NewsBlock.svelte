<script lang="ts">
	// What the team is up to: short dated items, each with an optional link.
	import type { NewsBlock } from '#lib/blocks/types.js';
	import Icon from '#lib/components/Icon.svelte';
	import Badge from '#lib/components/ui/Badge.svelte';
	import Card from '#lib/components/ui/Card.svelte';

	let { block }: { block: NewsBlock } = $props();
</script>

<Card class={block.span ?? ''} title={block.title} pad="flush">
	<ul class="ui-list" id={block.id}>
		{#each block.items as item (item.when)}
			<li>
				<div class="news">
					<Badge tone={item.tone} dot>{item.when}</Badge>
					<p>{item.text}</p>
					{#if item.link}
						<a class="news-link" href={item.link.href}>
							{item.link.label}<Icon name="arrow-right" size={18} />
						</a>
					{/if}
				</div>
			</li>
		{/each}
	</ul>
</Card>

<style>
	.news {
		display: grid;
		gap: var(--s-2);
		justify-items: start;
		padding: var(--pub-card-pad);
	}
	.news p {
		line-height: var(--lh-body);
	}
	.news-link {
		display: inline-flex;
		align-items: center;
		gap: var(--s-2);
		min-height: var(--tap);
		font-weight: var(--w-bold);
		color: var(--acc);
	}
	.news-link :global(svg) {
		transition: transform var(--dur-2) var(--ease-out);
	}
	@media (hover: hover) {
		.news-link:hover :global(svg) {
			transform: translateX(3px);
		}
	}
</style>
