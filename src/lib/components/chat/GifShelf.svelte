<script lang="ts">
	// The team's GIF shelf in a Sheet: a title filter and a two-column masonry of paused stills.
	// Picking one hands its id to the parent, which posts a message whose words are `gifToken(id)`.
	import { page } from '$app/state';
	import type { Shelf } from '#lib/chat-ui.js';
	import Field from '../ui/Field.svelte';
	import Sheet from '../ui/Sheet.svelte';
	import ChatGif from './ChatGif.svelte';

	let { open = $bindable(false), onpick }: { open?: boolean; onpick: (id: string) => void } =
		$props();

	const uid = $props.id();
	const gifs = $derived((page.data.shelf as Shelf | undefined)?.gifs ?? []);
	let q = $state('');
	const shown = $derived(
		q.trim() ? gifs.filter((g) => g.title.toLowerCase().includes(q.trim().toLowerCase())) : gifs
	);

	$effect(() => {
		if (open) q = '';
	});
</script>

<Sheet bind:open title="GIFs" size="tall">
	{#if !gifs.length}
		<p class="note">No GIFs on the shelf yet. Leaders add them in Rooms and shelf.</p>
	{:else}
		<Field
			id="{uid}-q"
			label="Find a GIF"
			type="search"
			bind:value={q}
			placeholder="Search by title"
		/>
		{#if shown.length}
			<ul class="cols">
				{#each shown as g (g.id)}
					<li>
						<button
							type="button"
							class="tile"
							aria-label={g.title}
							onclick={() => {
								open = false;
								onpick(g.id);
							}}
						>
							<ChatGif id={g.id} still controls={false} fill />
						</button>
					</li>
				{/each}
			</ul>
		{:else}
			<p class="note">No GIF has that title.</p>
		{/if}
	{/if}
</Sheet>

<style>
	.cols {
		columns: 2;
		column-gap: var(--s-2);
		margin: var(--s-3) 0 0;
		padding: 0;
		list-style: none;
	}
	.cols li {
		break-inside: avoid;
		margin-bottom: var(--s-2);
	}
	.tile {
		display: block;
		width: 100%;
		padding: 0;
		border: 0;
		border-radius: var(--r-sm);
		background: transparent;
		cursor: pointer;
		transition: transform var(--dur-1) var(--ease-out);
	}
	.tile:active {
		transform: scale(0.98); /* raw-ok: a press nudge, as every kit button */
	}
	.tile:focus-visible {
		outline: 3px solid var(--acc); /* raw-ok: the focus ring's width, as every kit control */
		outline-offset: 2px; /* raw-ok: the ring sits just outside the tile */
	}
	.note {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	@media (prefers-reduced-motion: reduce) {
		.tile {
			transition: none;
		}
	}
</style>
