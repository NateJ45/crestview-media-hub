<script lang="ts">
	// The media library: a grid of every picture with search, a filter by release, where each
	// is used, and "Add a picture" (MediaUpload in a sheet). A picture opens its own page.
	import { goto } from '$app/navigation';
	import { Badge, Button, Card, EmptyState, Sheet } from '#lib/components/ui/index.js';
	import AdminHeader from '../AdminHeader.svelte';
	import { fmtAgo } from '../format.js';
	import MediaUpload from './MediaUpload.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const FILTERS = [
		{ key: 'all', label: 'All' },
		{ key: 'ready', label: 'Ready for public pages' },
		{ key: 'needs-release', label: 'Needs a release' },
		{ key: 'archived', label: 'Archived' }
	] as const;

	let q = $state('');
	$effect.pre(() => {
		q = data.q;
	});
	let adding = $state(false);

	const go = (show: string, query = q) => {
		const p = new URLSearchParams();
		if (show !== 'all') p.set('show', show);
		if (query.trim()) p.set('q', query.trim());
		goto(`/admin/media${p.size ? `?${p}` : ''}`, { replaceState: true });
	};
</script>

<AdminHeader>
	{#snippet actions()}
		<Button icon="plus" onclick={() => (adding = true)}>Add a picture</Button>
	{/snippet}
</AdminHeader>

<div class="dash">
	<Card class="s-12">
		<div class="bar">
			<div class="adm-toggle" role="group" aria-label="Which pictures">
				{#each FILTERS as f (f.key)}
					<button type="button" aria-pressed={data.filter === f.key} onclick={() => go(f.key)}>
						{f.label}
					</button>
				{/each}
			</div>
			<form
				class="find"
				role="search"
				onsubmit={(e) => {
					e.preventDefault();
					go(data.filter);
				}}
			>
				<label class="visually-hidden" for="media-q">Search the pictures</label>
				<input
					id="media-q"
					class="input adm-search"
					type="search"
					placeholder="Search descriptions and captions"
					bind:value={q}
				/>
				<Button variant="secondary" type="submit">Search</Button>
			</form>
		</div>
		<p class="adm-count" aria-live="polite">
			{data.items.length}
			{data.items.length === 1 ? 'picture' : 'pictures'}
		</p>

		{#if data.items.length}
			<ul class="grid">
				{#each data.items as m (m.id)}
					<li>
						<a class="tile" href="/admin/media/{m.id}">
							<img
								src={m.image.src}
								alt={m.image.alt}
								width={m.image.width}
								height={m.image.height}
								loading="lazy"
								style:object-position={m.image.objectPosition}
							/>
							<span class="words">
								<span class="alt">{m.image.alt}</span>
								<span class="badges">
									{#if m.archived}
										<Badge>Archived</Badge>
									{:else if m.ready}
										<Badge tone="ok">Release on file</Badge>
									{:else}
										<Badge tone="warn">Needs a release</Badge>
									{/if}
								</span>
								<span class="adm-muted used">
									{m.usedOn.length ? `Used on: ${m.usedOn.join(', ')}` : 'Not used yet'}
								</span>
								<span class="adm-muted">Changed {fmtAgo(m.updatedAt)} by {m.updatedBy}</span>
							</span>
						</a>
					</li>
				{/each}
			</ul>
		{:else}
			<EmptyState title={data.q ? 'No pictures match that search' : 'No pictures here yet'}>
				{data.q ? 'Try fewer words, or show all pictures.' : 'Add a picture to start the library.'}
			</EmptyState>
		{/if}
	</Card>
</div>

<Sheet bind:open={adding} title="Add a picture" side="right">
	<MediaUpload onDone={() => (adding = false)} />
</Sheet>

<style>
	.bar {
		display: flex;
		flex-wrap: wrap;
		gap: 12px 16px;
		align-items: center;
		justify-content: space-between;
	}
	.find {
		display: flex;
		gap: 8px;
		flex: 1 1 20rem;
		justify-content: flex-end;
	}
	.grid {
		list-style: none;
		margin: 16px 0 0;
		padding: 0;
		display: grid;
		gap: 16px;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 260px), 1fr));
	}
	.tile {
		display: grid;
		height: 100%;
		border: 1px solid var(--line);
		border-radius: var(--r-lg);
		overflow: hidden;
		color: inherit;
		text-decoration: none;
		background: var(--sf);
		transition:
			transform var(--dur-1) var(--press),
			box-shadow var(--dur-1) var(--press);
	}
	@media (hover: hover) {
		.tile:hover {
			transform: translateY(-2px);
			box-shadow: var(--e-2);
		}
	}
	.tile:active {
		transform: scale(0.99);
	}
	.tile:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 2px;
	}
	.tile img {
		width: 100%;
		height: auto;
		aspect-ratio: 3 / 2;
		object-fit: cover;
		background: var(--sf2);
	}
	.words {
		display: grid;
		gap: 6px;
		padding: 12px 14px 14px;
	}
	.alt {
		font-weight: 700;
		display: -webkit-box;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		-webkit-box-orient: vertical;
		overflow: hidden;
	}
	.badges {
		display: flex;
		gap: 6px;
	}
	@media (prefers-reduced-motion: reduce) {
		.tile,
		.tile:hover,
		.tile:active {
			transition: none;
			transform: none;
		}
	}
</style>
