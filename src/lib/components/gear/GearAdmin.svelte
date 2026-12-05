<script lang="ts">
	// The coordinators' equipment list: a card per item that fills the width, each with its
	// state, open faults, Edit and Archive. Archived items sit in their own view and can come
	// back; nothing is deleted.
	import { fade } from 'svelte/transition';
	import { enhance } from '$app/forms';
	import ContentHeader from '#lib/components/content/ContentHeader.svelte';
	import Notice from '#lib/components/content/Notice.svelte';
	import { Button, Card, EmptyState, Field, Segmented } from '#lib/components/ui/index.js';
	import { gearHref, jobWords, type GearItemPrivate } from '#lib/gear.js';
	import { listFlip, prefersReducedMotion } from '#lib/motion.js';
	import GearForm from './GearForm.svelte';
	import GearState from './GearState.svelte';
	import GearTile from './GearTile.svelte';
	import type { GearPhoto } from '#lib/server/gear.js';

	let {
		items,
		archived,
		faults,
		guides,
		photos = {},
		library = [],
		message = null
	}: {
		items: GearItemPrivate[];
		archived: GearItemPrivate[];
		faults: Record<string, number>;
		photos?: Record<string, GearPhoto>;
		library?: { id: string; name: string; alt: string }[];
		guides: { slug: string; title: string }[];
		message?: string | null;
	} = $props();

	let view = $state('live');
	let query = $state('');
	let open = $state(false);
	let editing = $state<GearItemPrivate | null>(null);
	let saved = $state('');

	const pool = $derived(view === 'live' ? items : archived);
	const shown = $derived.by(() => {
		const q = query.trim().toLowerCase();
		return q
			? pool.filter((i) => `${i.name} ${i.room} ${jobWords(i.job)}`.toLowerCase().includes(q))
			: pool;
	});
	const watching = $derived(items.filter((i) => i.state !== 'working').length);
	const status = $derived(
		`${items.length} ${items.length === 1 ? 'item' : 'items'}, ${watching} to watch or out of action.`
	);

	function edit(item: GearItemPrivate | null) {
		editing = item;
		saved = '';
		open = true;
	}
</script>

<ContentHeader {status}>
	{#snippet primary()}
		<Button type="button" icon="plus" onclick={() => edit(null)}>Add gear</Button>
		<Button href="/admin/gear/stickers" variant="secondary" icon="print">Print stickers</Button>
		<Button href="/admin/gear/map" variant="secondary" icon="layers">Booth maps</Button>
		<Button href="/admin/gear/plans" variant="secondary" icon="layers">Plans</Button>
	{/snippet}
</ContentHeader>

{#if saved || message}<Notice>{saved || message}</Notice>{/if}

<div class="bar">
	<div class="find">
		<Field
			label="Search gear"
			id="gear-search"
			type="search"
			icon="search"
			placeholder="Name, room or job"
			autocomplete="off"
			bind:value={query}
		/>
	</div>
	<Segmented
		options={[
			{ value: 'live', label: 'In use' },
			{ value: 'archived', label: 'Archived' }
		]}
		bind:value={view}
		name="gear-view"
		legend="Which gear"
	/>
</div>

{#if shown.length === 0}
	<Card>
		<EmptyState
			icon="list"
			title={pool.length
				? 'Nothing matches'
				: view === 'live'
					? 'No gear yet'
					: 'Nothing is archived'}
		>
			{view === 'live' && !pool.length
				? 'Add the first item, then print its sticker.'
				: 'Archived items are kept, never deleted.'}
		</EmptyState>
	</Card>
{:else}
	<ul class="grid" data-tour="gear-admin-list">
		{#each shown as item (item.id)}
			<li animate:listFlip in:fade={{ duration: prefersReducedMotion() ? 0 : 160 }}>
				<Card as="article" label={item.name}>
					<div class="head">
						<GearTile kind={item.kind} job={item.job} photo={photos[item.photo] ?? null} />
						<div class="text">
							{#if view === 'live'}
								<a class="name" href={gearHref(item.id)}>{item.name}</a>
							{:else}
								<span class="name">{item.name}</span>
							{/if}
							<span class="meta">{item.room || 'No room set'} · {jobWords(item.job)}</span>
						</div>
					</div>
					<div class="lamps">
						<GearState state={item.state} />
						{#if faults[item.id]}
							<a class="open" href="/admin/faults?item={item.id}">
								{faults[item.id]} open {faults[item.id] === 1 ? 'fault' : 'faults'}
							</a>
						{/if}
					</div>
					{#if item.notes}<p class="notes">{item.notes}</p>{/if}
					<div class="acts">
						{#if view === 'live'}
							<Button
								type="button"
								size="sm"
								variant="secondary"
								icon="edit"
								onclick={() => edit(item)}
							>
								Edit
							</Button>
							<form method="post" action="?/archive" use:enhance>
								<input type="hidden" name="id" value={item.id} />
								<Button type="submit" size="sm" variant="quiet">Archive</Button>
							</form>
						{:else}
							<form method="post" action="?/unarchive" use:enhance>
								<input type="hidden" name="id" value={item.id} />
								<Button type="submit" size="sm" variant="secondary">Bring back</Button>
							</form>
						{/if}
					</div>
				</Card>
			</li>
		{/each}
	</ul>
{/if}

<GearForm bind:open item={editing} {guides} {library} onsaved={(m) => (saved = m)} />

<style>
	.bar {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-end;
		justify-content: space-between;
		gap: var(--s-3);
	}
	.find {
		flex: 1 1 14rem;
		max-width: 24rem;
		min-width: 0;
	}
	.grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 18rem), 1fr));
		gap: var(--gutter);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li {
		display: grid;
		min-width: 0;
	}
	.head {
		display: flex;
		align-items: center;
		gap: var(--s-4);
		min-width: 0;
	}
	.text {
		display: flex;
		flex-direction: column;
		min-width: 0;
		overflow-wrap: anywhere;
	}
	.name {
		font-size: var(--t-md);
		font-weight: var(--w-bold);
		line-height: var(--lh-head);
	}
	.meta,
	.notes {
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	.notes {
		margin: 0;
		overflow-wrap: anywhere;
	}
	.lamps,
	.acts {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2) var(--s-3);
	}
	.open {
		display: inline-flex;
		align-items: center;
		min-height: var(--tap);
		font-size: var(--t-sm);
		font-weight: var(--w-bold);
		color: var(--warn);
	}
	.acts {
		margin-top: auto;
	}
</style>
