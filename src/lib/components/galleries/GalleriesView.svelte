<script lang="ts">
	// Galleries shared with you: a grid of cards, one across on a small phone, two from 480 and as
	// many as fit from there. A card is a mosaic of up to three of its pictures (`coverSets`), the
	// name, the note (two lines) and how many pictures, and wears a context menu; leaders
	// also see who it is shared with and start a new gallery from the header (a sheet, never a
	// form parked above the pictures). Nothing here is a person's name: titles are the leader's
	// own words ("Easter 2026"), pictures are library-approved only.
	import { enhance } from '$app/forms';
	import Icon from '#lib/components/Icon.svelte';
	import {
		Button,
		EmptyState,
		Field,
		PageHeader,
		Sheet,
		StatusChip
	} from '#lib/components/ui/index.js';
	import {
		contextMenu,
		linkGroup,
		type CtxOptions
	} from '#lib/components/ui/context-menu.svelte.js';

	type G = Props['data']['galleries'][number];
	// A tile's menu offers what the gallery page already offers: open it, download it all, and
	// for leaders edit and share. Links keep their own open, new tab and copy link.
	const menuFor = (g: G): CtxOptions => ({
		links: true,
		media: true,
		items: () => ({
			label: g.title,
			groups: [
				linkGroup(`/my/galleries/${g.id}`),
				[
					g.pictures
						? {
								label: `Download all (${g.pictures})`,
								icon: 'download',
								href: `/my/galleries/${g.id}/download`
							}
						: null,
					data.mayManage
						? { label: 'Edit this gallery', icon: 'edit', href: `/my/galleries/${g.id}/edit` }
						: null,
					data.mayManage
						? {
								label: 'Share with a link',
								icon: 'link',
								href: `/my/galleries/${g.id}/edit?share=1`
							}
						: null
				]
			]
		})
	});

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
				<li use:contextMenu={menuFor(g)}>
					<a class="tile" href="/my/galleries/{g.id}">
						<span class="cover" data-n={Math.min(g.covers.length, 3)}>
							{#each g.covers as c, i (c.id)}
								<img
									src={c.thumb}
									srcset={c.srcset}
									sizes={i === 0
										? '(min-width: 1280px) 18rem, (min-width: 640px) 33vw, 100vw'
										: '(min-width: 640px) 10rem, 50vw'}
									alt=""
									loading="lazy"
								/>
							{:else}
								<span class="blank" aria-hidden="true"><Icon name="image" size={28} /></span>
							{/each}
						</span>
						<span class="body">
							<strong class="title">{g.title}</strong>
							{#if g.note}<span class="note">{g.note}</span>{/if}
							<span class="meta">
								<span class="fact">
									<Icon name="image" size={14} />
									{g.pictures}
									{g.pictures === 1 ? 'picture' : 'pictures'}
								</span>
								{#if g.archived}<StatusChip tone="neutral">Put away</StatusChip>{/if}
							</span>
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
		grid-template-columns: minmax(0, 1fr);
		gap: var(--s-3);
	}
	@media (min-width: 480px) {
		.grid {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}
	@media (min-width: 640px) {
		.grid {
			/* Two on a tablet, three from 1024, four or five on a wide screen: never one
			   stretched cover, and the same card width whatever the count. */
			grid-template-columns: repeat(auto-fill, minmax(max(17rem, 100% / 5), 1fr));
			gap: var(--gutter);
		}
	}
	.grid li {
		display: flex;
		min-width: 0;
	}
	/* The whole card is the link: a mosaic cover over the words, on the card surface. */
	.tile {
		flex: 1 1 auto;
		display: flex;
		flex-direction: column;
		color: inherit;
		text-decoration: none;
		border-radius: var(--r-lg);
		background: var(--sf);
		box-shadow: var(--e-1);
		overflow: hidden;
		transition: box-shadow var(--dur-2) var(--ease-out);
	}
	.tile:hover {
		box-shadow: var(--e-2);
	}
	.tile:focus-visible {
		outline: var(--ring-w-2) solid var(--ring);
		outline-offset: var(--ring-w-2);
	}
	/* One picture fills the cover; two sit side by side; three are one big and two stacked. */
	.cover {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--s-h);
		aspect-ratio: 16 / 10;
		background: var(--sf2);
		overflow: hidden;
	}
	.cover[data-n='2'] {
		grid-template-columns: repeat(2, minmax(0, 1fr));
	}
	.cover[data-n='3'] {
		grid-template-columns: 2fr 1fr;
		grid-template-rows: repeat(2, minmax(0, 1fr));
	}
	.cover[data-n='3'] img:first-child {
		grid-row: 1 / 3;
	}
	.cover img {
		width: 100%;
		height: 100%;
		min-height: 0;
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
	.body {
		flex: 1 1 auto;
		display: flex;
		flex-direction: column;
		gap: var(--s-1);
		padding: var(--s-3) var(--s-4) var(--s-4);
		min-width: 0;
	}
	.title {
		font-size: var(--t-md);
		line-height: var(--lh-snug);
		overflow-wrap: break-word;
	}
	.note {
		color: var(--ink2);
		font-size: var(--t-sm);
		display: -webkit-box;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		-webkit-box-orient: vertical;
		overflow: hidden;
	}
	.meta {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2);
		margin-top: auto;
		padding-top: var(--s-2);
	}
	.fact {
		display: inline-flex;
		align-items: center;
		gap: var(--s-1);
		color: var(--ink2);
		font-size: var(--t-sm);
		font-variant-numeric: tabular-nums;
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
