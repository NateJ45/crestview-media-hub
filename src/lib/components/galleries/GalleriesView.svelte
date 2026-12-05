<script lang="ts">
	// Galleries shared with you: a card per set, its first picture, its name and how many pictures.
	// Leaders see an audience line and a form to start a new gallery. Nothing here is a person's
	// name: titles are the leader's own words ("Easter 2026"), pictures are library-approved only.
	import { enhance } from '$app/forms';
	import {
		AutoGrid,
		Button,
		Card,
		EmptyState,
		Field,
		PageHeader
	} from '#lib/components/ui/index.js';

	type Props = {
		data: import('../../../routes/(team)/my/galleries/$types.js').PageData;
		form?: import('../../../routes/(team)/my/galleries/$types.js').ActionData;
	};
	let { data, form }: Props = $props();
	let title = $state('');
</script>

<svelte:head><title>Galleries</title></svelte:head>

<div class="page-wrap page-col">
	<PageHeader title="Galleries" lede="Pictures the church has cleared for you to use." />

	{#if data.mayManage}
		<Card title="New gallery" level={2} sem="galleries">
			<form method="POST" action="?/create" use:enhance class="new">
				<div class="grow">
					<Field id="g-new" name="title" label="Name" bind:value={title} max={80} required />
				</div>
				<Button type="submit">Make gallery</Button>
			</form>
			{#if form?.message}<p class="bad" role="alert">{form.message}</p>{/if}
		</Card>
	{/if}

	{#if data.galleries.length}
		<AutoGrid min="15rem" label="Galleries">
			{#each data.galleries as g (g.id)}
				<a class="card" href="/my/galleries/{g.id}">
					<span class="cover">
						{#if g.cover}
							<img
								src={g.cover.thumb}
								srcset={g.cover.srcset}
								sizes="15rem"
								alt=""
								loading="lazy"
							/>
						{/if}
					</span>
					<span class="body">
						<strong>{g.title}</strong>
						<span class="muted">
							{g.pictures}
							{g.pictures === 1 ? 'picture' : 'pictures'}{g.archived ? ' · Put away' : ''}
						</span>
						{#if g.audience}<span class="muted">Shared with: {g.audience}</span>{/if}
					</span>
				</a>
			{/each}
		</AutoGrid>
	{:else}
		<EmptyState title="Nothing shared yet">
			When a leader shares a gallery with you, it shows up here.
		</EmptyState>
	{/if}
</div>

<style>
	.new {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-end;
		gap: var(--s-3);
	}
	.grow {
		flex: 1 1 14rem;
	}
	.bad {
		margin: var(--s-2) 0 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.card {
		display: grid;
		border-radius: var(--r-lg);
		background: var(--sf);
		box-shadow: var(--elev-raised);
		overflow: hidden;
		color: inherit;
		text-decoration: none;
	}
	.cover {
		display: block;
		aspect-ratio: 3 / 2;
		background: var(--sf2);
	}
	.cover img {
		width: 100%;
		height: 100%;
		object-fit: cover;
		display: block;
	}
	.body {
		display: grid;
		gap: var(--s-1);
		padding: var(--s-3) var(--s-4);
	}
	.muted {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
</style>
