<script lang="ts">
	// The picker's Shelf tab (build A1): the team's own GIFs and emoji, which leaders keep in Chat
	// settings (GIF shelf, Emoji). One search box filters both by title or name. A GIF posts at once;
	// an emoji goes into the field. A star on a shelf GIF keeps it in Favourites (D1, per person).
	import { page } from '$app/state';
	import { gifToken } from '#lib/chat.js';
	import { type ChatPrefs } from '#lib/chat-prefs.js';
	import { favs } from '#lib/chat-favs.svelte.js';
	import type { Shelf } from '#lib/chat-ui.js';
	import Icon from '../Icon.svelte';
	import Field from '../ui/Field.svelte';
	import ChatGif from './ChatGif.svelte';

	let { onpick, onemoji }: { onpick: (token: string) => void; onemoji: (code: string) => void } =
		$props();

	const uid = $props.id();
	const shelf = $derived(page.data.shelf as Shelf | undefined);
	const still = $derived(
		(page.data.chatMe as { prefs?: ChatPrefs } | undefined)?.prefs?.gifAutoplay === false
	);
	favs.seed(page.data.gifFavs as string[] | undefined);
	let q = $state('');
	const needle = $derived(q.trim().toLowerCase());
	const gifs = $derived(
		(shelf?.gifs ?? []).filter((g) => !needle || g.title.toLowerCase().includes(needle))
	);
	const emoji = $derived(
		(shelf?.emoji ?? []).filter(
			(e) => !needle || e.code.includes(needle) || e.label.toLowerCase().includes(needle)
		)
	);

	const star = (id: string) => favs.toggle(`gif:${id}`);
</script>

<div class="shelf">
	<Field
		id="{uid}-q"
		label="Search the shelf"
		hideLabel
		type="search"
		bind:value={q}
		placeholder="Search the team’s GIFs and emoji"
	/>
	<div class="scroll">
		{#if !shelf?.gifs.length && !shelf?.emoji.length}
			<p class="note">The shelf is empty for now. Leaders add GIFs and emoji in Chat settings.</p>
		{:else}
			{#if emoji.length}
				<h3 class="h">Team emoji</h3>
				<ul class="emoji" aria-label="Team emoji">
					{#each emoji as e (e.code)}
						<li>
							<button
								type="button"
								class="e"
								aria-label={e.label || e.code}
								onclick={() => onemoji(`:${e.code}:`)}
							>
								<img src={e.url} alt="" draggable="false" />
							</button>
						</li>
					{/each}
				</ul>
			{/if}
			{#if gifs.length}
				<h3 class="h">Team GIFs</h3>
				<ul class="grid" aria-label="Team GIFs">
					{#each gifs as g (g.id)}
						{@const ref = `gif:${g.id}`}
						<li class="cell">
							<button
								type="button"
								class="pick"
								aria-label="Send {g.title}"
								onclick={() => onpick(gifToken(g.id))}
							>
								<ChatGif id={g.id} controls={false} fill {still} />
							</button>
							<button
								type="button"
								class="star"
								class:on={favs.has(ref)}
								aria-pressed={favs.has(ref)}
								aria-label={favs.has(ref)
									? `Take ${g.title} out of Favourites`
									: `Add ${g.title} to Favourites`}
								onclick={() => void star(g.id)}
							>
								<Icon name="star" size={16} stroke={2.2} />
							</button>
						</li>
					{/each}
				</ul>
			{/if}
			{#if needle && !gifs.length && !emoji.length}
				<p class="note">Nothing on the shelf matches that.</p>
			{/if}
		{/if}
	</div>
</div>

<style>
	.shelf {
		display: flex;
		flex-direction: column;
		gap: var(--s-2);
		height: 100%;
		min-height: 0;
	}
	.scroll {
		flex: 1;
		min-height: 0;
		overflow-y: auto;
		overscroll-behavior: contain;
	}
	.h {
		margin: var(--s-2) 0;
		color: var(--ink2);
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
		letter-spacing: var(--track-caps);
		text-transform: uppercase;
	}
	.emoji {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(var(--input-h), 1fr));
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.e {
		display: grid;
		place-items: center;
		width: 100%;
		height: var(--input-h);
		padding: 0;
		border: 0;
		border-radius: var(--r-sm);
		background: transparent;
		cursor: pointer;
	}
	.e:hover {
		background: var(--sf2);
	}
	.e img {
		width: var(--s-6);
		height: var(--s-6);
		object-fit: contain;
	}
	.grid {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: var(--s-2);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.cell {
		position: relative;
	}
	.pick {
		display: block;
		width: 100%;
		aspect-ratio: 4 / 3;
		padding: 0;
		overflow: hidden;
		border: 0;
		border-radius: var(--r-sm);
		background: var(--sf2);
		cursor: pointer;
	}
	.pick :global(.box) {
		width: 100%;
		height: 100%;
		aspect-ratio: auto;
		border-radius: 0;
	}
	.pick :global(.pic) {
		object-fit: cover;
	}
	.star {
		position: absolute;
		inset-block-start: var(--s-1);
		inset-inline-end: var(--s-1);
		display: grid;
		place-items: center;
		width: var(--icon-btn);
		height: var(--icon-btn);
		padding: 0;
		border: 0;
		border-radius: var(--r-pill);
		background: color-mix(in srgb, var(--black) 55%, transparent);
		color: var(--white);
		cursor: pointer;
	}
	.star.on {
		background: var(--card);
		color: var(--game-gold);
	}
	.star.on :global(svg) {
		fill: currentColor;
	}
	.e:focus-visible,
	.pick:focus-visible,
	.star:focus-visible {
		outline: 3px solid var(--acc); /* raw-ok: the focus ring's width, as every kit control */
		outline-offset: 2px; /* raw-ok: the ring sits just outside the tile */
	}
	.note {
		margin: 0;
		padding: var(--s-3) 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	@media (pointer: coarse) {
		.e {
			height: var(--tap);
		}
		.star {
			width: var(--tap);
			height: var(--tap);
		}
	}
</style>
