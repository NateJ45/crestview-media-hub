<script lang="ts">
	// A /go link that cannot do its job: it has run out, or the Sunday has changed. Always
	// words, never an error. `current` is what the rota says now.
	import { Button, Card, EmptyState } from '#lib/components/ui/index.js';

	let {
		title,
		body,
		current = null
	}: { title: string; body: string; current?: string | null } = $props();
</script>

<Card pad="lg" label={title}>
	<EmptyState {title} icon="calendar">
		{body}
		{#if current}<span class="now">{current}</span>{/if}
		{#snippet action()}
			<Button size="lg" full href="/sign-in?next=/my">Sign in to see your Sundays</Button>
		{/snippet}
	</EmptyState>
</Card>

<style>
	.now {
		display: block;
		margin-top: var(--s-3);
		font-weight: var(--w-semi);
		color: var(--ink);
	}
</style>
