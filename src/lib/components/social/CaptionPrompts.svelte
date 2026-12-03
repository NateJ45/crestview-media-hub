<script lang="ts">
	// Calm lines beside a youth caption (tags, school-sounding hashtags). They never stop a save.
	import Icon from '../Icon.svelte';

	let { lines }: { lines: string[] } = $props();
</script>

{#if lines.length}
	<ul class="prompts" aria-label="Things to check in this caption">
		{#each lines as l (l)}
			<li><Icon name="info" size={16} /><span>{l}</span></li>
		{/each}
	</ul>
{/if}

<style>
	.prompts {
		display: grid;
		gap: var(--s-1);
		margin: 0;
		padding: var(--s-2) var(--s-3);
		list-style: none;
		border-radius: var(--r-sm);
		background: var(--accbg);
		color: var(--ink);
		font-size: var(--t-sm);
	}
	.prompts li {
		display: flex;
		align-items: flex-start;
		gap: var(--s-2);
	}
	.prompts :global(svg) {
		flex: none;
		margin-top: var(--s-h);
		color: var(--acc);
	}
</style>
