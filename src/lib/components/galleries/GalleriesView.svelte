<script lang="ts">
	// Galleries shared with you: a cover-led grid, two across on a phone, three on a tablet and as
	// many as fit from there. A tile is the first picture, the name and how many pictures; leaders
	// also see who it is shared with and start a new gallery from the header (a sheet, never a
	// form parked above the pictures). Nothing here is a person's name: titles are the leader's
	// own words ("Easter 2026"), pictures are library-approved only.
	import { enhance } from '$app/forms';
	import Icon from '#lib/components/Icon.svelte';
	import { Button, EmptyState, Field, PageHeader, Sheet } from '#lib/components/ui/index.js';

	type Props = {
		data: import('../../../routes/(team)/my/galleries/$types.js').PageData;
		form?: import('../../../routes/(team)/my/galleries/$types.js').ActionData;
	};
	let { data, form }: Props = $props();
	let title = $state('');
	let adding = $state(false);
	let busy = $state(false);
	const openNew = () => (adding = true);
</script>

<svelte:head><title>Galleries</title></svelte:head>

<div class="page-wrap page-col fill col">
	<PageHeader
		title="Galleries"
		lede="Pictures the church has cleared for you to use."
		status={data.galleries.length
			? `${data.galleries.length} ${data.galleries.length === 1 ? 'gallery' : 'galleries'}`
			: undefined}
		primary={data.mayManage ? { label: 'New gallery', icon: 'plus', onclick: openNew } : undefined}
	/>

	{#if data.galleries.length}
		<ul class="grid" aria-label="Galleries">
			{#each data.galleries as g (g.id)}
				<li>
					<a class="tile" href="/my/galleries/{g.id}">
						<span class="cover">
							{#if g.cover}
								<img
									src={g.cover.thumb}
									srcset={g.cover.srcset}
									sizes="(min-width: 1280px) 16rem, (min-width: 640px) 33vw, 50vw"
									alt=""
									loading="lazy"
								/>
							{:else}
								<span class="blank" aria-hidden="true"><Icon name="image" size={28} /></span>
							{/if}
							<span class="count">
								<Icon name="image" size={14} />
								{g.pictures}<span class="visually-hidden">
									{g.pictures === 1 ? ' picture' : ' pictures'}
								</span>
							</span>
						</span>
						<span class="body">
							<strong>{g.title}</strong>
							{#if g.archived}<span class="muted">Put away</span>{/if}
							{#if g.audience}<span class="muted">Shared with {g.audience}</span>{/if}
						</span>
					</a>
				</li>
			{/each}
		</ul>
	{:else}
		<div class="empty">
			<EmptyState
				title={data.mayManage ? 'No galleries yet' : 'Nothing shared with you yet'}
				icon="image"
				hue="indigo"
				kind={data.mayManage ? 'first' : 'nobody'}
			>
				{data.mayManage
					? 'A gallery is a set of cleared library pictures a team can look through and download. Start one, then pick its pictures.'
					: 'When a leader shares a gallery with your team it shows up here, ready to download.'}
				{#snippet action()}
					<!-- A phone already has this button docked at the foot: never draw it twice. -->
					{#if data.mayManage}<span class="from-640">
							<Button icon="plus" onclick={openNew}>New gallery</Button>
						</span>{/if}
				{/snippet}
			</EmptyState>
		</div>
	{/if}
</div>

{#if data.mayManage}
	<Sheet
		bind:open={adding}
		title="New gallery"
		subtitle="Name it first. You pick the pictures and who sees it next."
		width="narrow"
		dirty={title.trim() !== ''}
		ondiscard={() => (title = '')}
	>
		<form
			id="g-new-form"
			method="POST"
			action="?/create"
			use:enhance={() => {
				busy = true;
				return async ({ update }) => {
					busy = false;
					await update();
				};
			}}
		>
			<Field
				id="g-new"
				name="title"
				label="Name"
				bind:value={title}
				max={80}
				required
				hint="For example the event and the year. Never a person's name."
				error={form?.message || undefined}
			/>
		</form>
		{#snippet footer()}
			<Button variant="secondary" onclick={() => (adding = false)}>Cancel</Button>
			<Button type="submit" form="g-new-form" {busy} busyLabel="Making" disabled={!title.trim()}>
				Make gallery
			</Button>
		{/snippet}
	</Sheet>
{/if}

<style>
	.from-640 {
		display: none;
	}
	@media (min-width: 640px) {
		.from-640 {
			display: contents;
		}
	}
	.col {
		display: flex;
		flex-direction: column;
	}
	.grid {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: var(--s-3);
	}
	@media (min-width: 640px) {
		.grid {
			/* Three on a tablet, four at 1280, six on a wide screen: never one stretched cover. */
			grid-template-columns: repeat(auto-fill, minmax(max(13.5rem, 100% / 7), 1fr));
			gap: var(--gutter);
		}
	}
	.tile {
		display: grid;
		gap: var(--s-2);
		color: inherit;
		text-decoration: none;
		border-radius: var(--r-lg);
	}
	.tile:focus-visible {
		outline: var(--ring-w-2) solid var(--ring);
		outline-offset: var(--ring-w-2);
	}
	.cover {
		position: relative;
		display: block;
		aspect-ratio: 4 / 3;
		border-radius: var(--r-lg);
		overflow: hidden;
		background: var(--sf2);
		box-shadow: var(--ring);
	}
	.cover img {
		width: 100%;
		height: 100%;
		object-fit: cover;
		display: block;
		transition: transform var(--dur-3) var(--ease-out);
	}
	.tile:hover .cover img {
		transform: scale(1.03);
	}
	.blank {
		display: grid;
		place-items: center;
		height: 100%;
		color: var(--ink3);
	}
	.count {
		position: absolute;
		inset: auto auto var(--s-2) var(--s-2);
		display: inline-flex;
		align-items: center;
		gap: var(--s-1);
		padding: var(--s-h) var(--s-2);
		border-radius: var(--r-pill);
		background: var(--sf);
		color: var(--ink);
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
		font-variant-numeric: tabular-nums;
	}
	.body {
		display: grid;
		gap: var(--s-h);
		padding: 0 var(--s-1);
		min-width: 0;
	}
	.body strong {
		overflow-wrap: anywhere;
	}
	.muted {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.empty {
		flex: 1 1 auto;
		display: grid;
		place-items: center;
		border-radius: var(--r-lg);
		background: var(--sf);
		box-shadow: var(--ring);
		padding: var(--s-8) var(--s-4);
	}
	@media (prefers-reduced-motion: reduce) {
		.cover img {
			transition: none;
		}
		.tile:hover .cover img {
			transform: none;
		}
	}
</style>
