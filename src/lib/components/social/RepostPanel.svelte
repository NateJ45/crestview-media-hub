<script lang="ts">
	// "Worth reposting" on the week board: the titles of posts the poster marked in the look-back,
	// each with "Plan it again" (an Idea card for this week). Titles only: no numbers ever reach
	// this panel, because it shows to everyone on the desk. Calm and small; nothing is nagged.
	import { keepQuery } from '#lib/keep-query.js';
	import { page } from '$app/state';
	import { enhance } from '$app/forms';
	import { Button, Card, Hidden } from '#lib/components/ui/index.js';

	let {
		ideas,
		week
	}: {
		ideas: { id: string; title: string }[];
		week: string;
	} = $props();

	let busy = $state('');
</script>

<Card title="Worth reposting" titleId="social-reposts" sem="social" class="reposts">
	<p class="lede">
		A post that did well can go out again as it is. Add one to this week as an idea.
	</p>
	<ul class="list" aria-labelledby="social-reposts">
		{#each ideas as r (r.id)}
			<li>
				<span class="name">{r.title}</span>
				<form
					method="POST"
					action={keepQuery(page.url, 'again')}
					use:enhance={() => {
						busy = r.id;
						return async ({ update }) => {
							await update({ reset: false });
							busy = '';
						};
					}}
				>
					<Hidden fields={{ id: r.id, week }} />
					<Button type="submit" size="sm" variant="secondary" icon="plus" busy={busy === r.id}>
						Plan it again<span class="visually-hidden">: {r.title}</span>
					</Button>
				</form>
			</li>
		{/each}
	</ul>
</Card>

<style>
	.lede {
		margin: 0 0 var(--s-3);
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.list {
		display: grid;
		gap: var(--s-2);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.list li {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-2) var(--s-4);
		min-height: 44px;
	}
	.name {
		flex: 1 1 14rem;
		min-width: 0;
		font-weight: var(--w-semi);
		overflow-wrap: anywhere;
	}
</style>
