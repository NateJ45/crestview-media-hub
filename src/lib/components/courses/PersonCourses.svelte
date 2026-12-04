<script lang="ts">
	import EmptyState from '#lib/components/ui/EmptyState.svelte';
	// A person's Courses card: each live course and where they are, in words.
	import { Badge, Card } from '#lib/components/ui/index.js';

	let {
		courses
	}: {
		courses: { slug: string; title: string; words: string; tone: 'ok' | 'info' | 'neutral' }[];
	} = $props();
	const passed = $derived(courses.filter((c) => c.tone === 'ok').length);
</script>

<Card title="Courses" figure={`${passed} of ${courses.length} passed`}>
	{#if courses.length}
		<ul>
			{#each courses as c (c.slug)}
				<li>
					<span>{c.title}</span>
					{#if c.tone === 'neutral'}
						<span class="adm-muted">{c.words}</span>
					{:else}
						<Badge tone={c.tone} dot={c.tone === 'ok'}>{c.words}</Badge>
					{/if}
				</li>
			{/each}
		</ul>
	{:else}
		<EmptyState variant="line" title="No courses are published yet." />
	{/if}
</Card>

<style>
	ul {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: var(--s-3);
	}
	li {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		align-items: center;
		gap: var(--s-2);
		overflow-wrap: anywhere;
	}
</style>
