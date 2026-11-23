<script lang="ts">
	// Archived courses with "Bring back" (the form posts to the page's ?/unarchive action).
	import { enhance } from '$app/forms';
	import { Button, Card } from '#lib/components/ui/index.js';

	let { courses }: { courses: { slug: string; title: string }[] } = $props();
</script>

<Card title="Archived" figure={`${courses.length}`}>
	<ul>
		{#each courses as c (c.slug)}
			<li>
				<span>{c.title}</span>
				<form method="POST" action="?/unarchive" use:enhance>
					<input type="hidden" name="slug" value={c.slug} />
					<Button type="submit" variant="secondary">
						Bring back<span class="visually-hidden"> {c.title}</span>
					</Button>
				</form>
			</li>
		{/each}
	</ul>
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
		gap: var(--s-3);
		overflow-wrap: anywhere;
	}
</style>
