<script lang="ts">
	// The calm "Before everyone can sign in" card on the Roles screen: an AV leader who cannot sign
	// in yet (no Roster person by that name, or no email), as a short list. Draws nothing when
	// there are none.
	import { Card } from '#lib/components/ui/index.js';
	import Icon from '#lib/components/Icon.svelte';

	let { problems }: { problems: string[] } = $props();
</script>

{#if problems.length}
	<Card sem="roles" title="Before everyone can sign in">
		<ul class="problems">
			{#each problems as p (p)}
				<li><Icon name="info" size={18} /><span>{p}</span></li>
			{/each}
		</ul>
		<p class="adm-muted problems-note">
			These clear themselves once the name or email is fixed on People.
		</p>
	</Card>
{/if}

<style>
	.problems {
		margin: 0;
		padding: 0;
		list-style: none;
		display: grid;
		gap: var(--s-3);
	}
	.problems li {
		display: flex;
		align-items: flex-start;
		gap: var(--s-3);
		color: var(--ink);
		font-size: var(--t-sm);
	}
	.problems li :global(svg) {
		flex: none;
		margin-top: 0.1em;
		color: var(--acc);
	}
	.problems-note {
		margin: var(--s-3) 0 0;
	}
</style>
