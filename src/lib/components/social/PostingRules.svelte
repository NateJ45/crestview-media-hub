<script lang="ts">
	// The posting rules card, with a link to edit the lists for people who may.
	import { Card } from '#lib/components/ui/index.js';

	let {
		policy,
		editLink
	}: {
		policy: { id: string; text: string; why?: string | null }[];
		editLink?: string | null;
	} = $props();
</script>

<Card
	title="Our posting rules"
	titleId="social-rules"
	sem="social"
	class="rules"
	link={editLink ? { href: editLink, label: 'Edit the lists' } : undefined}
>
	<ul class="rule-list" aria-labelledby="social-rules">
		{#each policy as r (r.id)}
			<li>
				<strong>{r.text}</strong>
				{#if r.why}<span class="why">{r.why}</span>{/if}
			</li>
		{/each}
	</ul>
</Card>

<style>
	:global(.rules) {
		margin-top: var(--s-5);
	}
	.rule-list {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 22rem), 1fr));
		gap: var(--s-3) var(--s-5);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.rule-list li {
		display: grid;
		gap: var(--s-h);
	}
	.why {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
</style>
