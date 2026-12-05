<script lang="ts">
	// The picker's GIFs tab (build A1, DESIGN.md "Message bar and picker"). With no words typed it
	// shows two columns of playing category tiles, each with a dark label that keeps AA contrast:
	// Favourites, Trending, then the quick words (`GIF_WORDS`). A tile opens its GIFs; typing searches.
	// Every Giphy request goes to our own /my/chat/gifs (rated G on the server, words never kept);
	// this component never talks to Giphy. A star on any GIF keeps it in Favourites (D1, per person).
	// With GIF search off (switch or key), the tab shows Favourites and points to the team shelf.
	import { onDestroy, onMount } from 'svelte';
	import { page } from '$app/state';
	import { gifToken } from '#lib/chat.js';
	import { GIF_WORDS, type ChatPrefs } from '#lib/chat-prefs.js';
	import { favs } from '#lib/chat-favs.svelte.js';
	import { giphyPicture, giphyToken, type GifHit } from '#lib/giphy.js';
	import Icon from '../Icon.svelte';
	import Field from '../ui/Field.svelte';
	import ChatGif from './ChatGif.svelte';
	import GiphyGif from './GiphyGif.svelte';

	let { onpick }: { onpick: (token: string) => void } = $props();

	const uid = $props.id();
	const canSearch = $derived(page.data.gifSearch === true);
	const still = $derived(
		(page.data.chatMe as { prefs?: ChatPrefs } | undefined)?.prefs?.gifAutoplay === false
	);
	favs.seed(page.data.gifFavs as string[] | undefined);

	let q = $state('');
	/** What the grid shows: the tiles, Favourites, Trending, or a word's results. */
	let view = $state<'home' | 'fav' | 'list'>('home');
	let heading = $state('');
	let hits = $state<GifHit[]>([]);
	let trending = $state<GifHit[]>([]);
	let busy = $state(false);
	let message = $state('');
	let timer: ReturnType<typeof setTimeout> | undefined;
	let run = 0;

	async function fetchHits(words: string): Promise<GifHit[] | null> {
		const res = await fetch(`/my/chat/gifs?q=${encodeURIComponent(words)}&offset=0`, {
			headers: { accept: 'application/json' }
		});
		const body = (await res.json().catch(() => ({}))) as { hits?: GifHit[]; message?: string };
		if (!res.ok || !body.hits) {
			message = body.message ?? 'GIF search is not available right now.';
			return null;
		}
		return body.hits;
	}

	async function show(words: string, label: string) {
		const mine = ++run;
		view = 'list';
		heading = label;
		busy = true;
		message = '';
		try {
			const got = words ? await fetchHits(words) : trending.length ? trending : await fetchHits('');
			if (mine !== run) return;
			hits = got ?? [];
			if (got && !got.length) message = 'No GIFs found. Try another word.';
		} catch {
			if (mine === run) message = 'Could not reach GIF search. Check the connection and try again.';
		} finally {
			if (mine === run) busy = false;
		}
	}

	function typed() {
		clearTimeout(timer);
		timer = setTimeout(() => {
			const w = q.trim();
			if (!w) {
				view = 'home';
				return;
			}
			void show(w, `Results for “${w}”`);
		}, 400);
	}

	onMount(async () => {
		if (!canSearch) return;
		try {
			trending = (await fetchHits('')) ?? [];
		} catch {
			trending = [];
		}
	});
	onDestroy(() => clearTimeout(timer));

	const refOf = (h: GifHit) => `giphy:${h.ref}`;
	const star = (ref: string) => favs.toggle(ref);
	function pickFav(ref: string) {
		onpick(ref.startsWith('gif:') ? gifToken(ref.slice(4)) : giphyToken(ref.slice(6)));
	}

	// The tiles: Favourites (its newest GIF behind it), Trending, then the quick words, each over one
	// of the trending GIFs so the grid plays without a request per tile.
	const tiles = $derived([
		{ key: 'fav', label: 'Favourites', icon: 'star', bg: null as GifHit | null, fav: favs.list[0] },
		{ key: 'trending', label: 'Trending', icon: 'bolt', bg: trending[0] ?? null, fav: undefined },
		...GIF_WORDS.map((w, i) => ({
			key: w,
			label: w,
			icon: '',
			bg: trending[i + 1] ?? null,
			fav: undefined as string | undefined
		}))
	]);
	const favPic = (ref: string | undefined) =>
		ref?.startsWith('giphy:') ? giphyPicture(ref.slice(6)) : null;
</script>

{#snippet starButton(ref: string, title: string)}
	<button
		type="button"
		class="star"
		class:on={favs.has(ref)}
		aria-pressed={favs.has(ref)}
		aria-label={favs.has(ref) ? `Take ${title} out of Favourites` : `Add ${title} to Favourites`}
		onclick={() => void star(ref)}
	>
		<Icon name="star" size={16} stroke={2.2} />
	</button>
{/snippet}

<div class="gifs">
	{#if canSearch}
		<Field
			id="{uid}-q"
			label="Search GIFs"
			hideLabel
			type="search"
			bind:value={q}
			oninput={typed}
			maxlength={50}
			placeholder="Search GIFs"
		/>
	{/if}

	{#if view !== 'home' || !canSearch}
		<div class="bar">
			{#if canSearch}
				<button
					type="button"
					class="back"
					onclick={() => {
						view = 'home';
						q = '';
					}}
				>
					<Icon name="arrow-left" size={16} />
					<span>All GIFs</span>
				</button>
			{/if}
			<h3 class="h">{view === 'list' ? heading : 'Favourites'}</h3>
		</div>
	{/if}

	<div class="scroll">
		{#if view === 'home' && canSearch}
			<ul class="tiles" aria-label="GIF categories">
				{#each tiles as t (t.key)}
					{@const fp = t.key === 'fav' ? favPic(t.fav) : null}
					<li>
						<button
							type="button"
							class="tile"
							onclick={() =>
								t.key === 'fav'
									? (view = 'fav')
									: t.key === 'trending'
										? show('', 'Trending')
										: show(t.label, t.label)}
						>
							{#if fp}
								<GiphyGif
									src={fp.url}
									width={fp.width}
									height={fp.height}
									alt=""
									loop
									controls={false}
									fill
									{still}
								/>
							{:else if t.fav?.startsWith('gif:')}
								<ChatGif id={t.fav.slice(4)} controls={false} fill {still} />
							{:else if t.bg}
								<GiphyGif
									src={t.bg.preview}
									width={t.bg.width}
									height={t.bg.height}
									alt=""
									loop
									controls={false}
									fill
									{still}
								/>
							{/if}
							<span class="label">
								{#if t.icon}<Icon name={t.icon as 'star'} size={16} stroke={2.2} />{/if}
								<span>{t.label}</span>
							</span>
						</button>
					</li>
				{/each}
			</ul>
		{:else if view === 'fav' || !canSearch}
			{#if favs.list.length}
				<ul class="grid" aria-label="Favourite GIFs">
					{#each favs.list as ref (ref)}
						{@const gp = favPic(ref)}
						<li class="cell">
							<button
								type="button"
								class="pick"
								aria-label="Send this GIF"
								onclick={() => pickFav(ref)}
							>
								{#if gp}
									<GiphyGif
										src={gp.url}
										width={gp.width}
										height={gp.height}
										alt="A favourite GIF"
										loop
										controls={false}
										fill
										{still}
									/>
								{:else}
									<ChatGif id={ref.slice(4)} controls={false} fill {still} />
								{/if}
							</button>
							{@render starButton(ref, 'this GIF')}
						</li>
					{/each}
				</ul>
			{:else}
				<p class="note">
					No favourites yet. Press the star on any GIF to keep it here.
					{#if !canSearch}The Shelf tab has the team’s GIFs.{/if}
				</p>
			{/if}
		{:else}
			<p class="note" role="status" aria-live="polite">
				{#if busy && !hits.length}Searching{:else if message}{message}{/if}
			</p>
			{#if hits.length}
				<ul class="grid" aria-label="GIF results">
					{#each hits as h (h.id)}
						<li class="cell">
							<button
								type="button"
								class="pick"
								aria-label={h.title}
								onclick={() => onpick(giphyToken(h.ref))}
							>
								<GiphyGif
									src={h.preview}
									width={h.width}
									height={h.height}
									alt={h.title}
									loop
									controls={false}
									fill
									{still}
								/>
							</button>
							{@render starButton(refOf(h), h.title || 'this GIF')}
						</li>
					{/each}
				</ul>
			{/if}
		{/if}
	</div>
	{#if canSearch}<p class="credit">Powered by GIPHY</p>{/if}
</div>

<style>
	.gifs {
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
	.bar {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		min-height: var(--icon-btn);
	}
	.back {
		display: inline-flex;
		align-items: center;
		gap: var(--s-1);
		min-height: var(--icon-btn);
		padding: 0 var(--s-2);
		border: 0;
		border-radius: var(--r-sm);
		background: var(--sf2);
		color: var(--ink);
		font: inherit;
		font-size: var(--t-sm);
		cursor: pointer;
	}
	.h {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		text-transform: capitalize;
	}
	/* Two columns of short, wide tiles; the GIF fills the tile and a dark band carries the word. */
	.tiles,
	.grid {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: var(--s-2);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.tile {
		position: relative;
		display: block;
		width: 100%;
		aspect-ratio: 16 / 9;
		padding: 0;
		overflow: hidden;
		border: 0;
		border-radius: var(--r-sm);
		background: var(--sf2);
		cursor: pointer;
		transition: transform var(--dur-1) var(--ease-out);
	}
	.tile :global(.box),
	.pick :global(.box) {
		width: 100%;
		height: 100%;
		aspect-ratio: auto;
		border-radius: 0;
	}
	.tile :global(.pic),
	.pick :global(.pic) {
		object-fit: cover;
	}
	/* The word sits on a solid dark wash, so it reads at AA over any picture in either theme. */
	.label {
		position: absolute;
		inset: 0;
		display: flex;
		align-items: center;
		justify-content: center;
		gap: var(--s-1h);
		padding: var(--s-2);
		background: color-mix(in srgb, var(--black) 62%, transparent);
		color: var(--white);
		font-size: var(--t-base);
		font-weight: var(--w-bold);
		text-transform: capitalize;
	}
	.tile:hover .label {
		background: color-mix(in srgb, var(--black) 48%, transparent);
	}
	.tile:active {
		transform: scale(0.98); /* raw-ok: a press nudge, as every kit button */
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
	.tile:focus-visible,
	.pick:focus-visible,
	.star:focus-visible,
	.back:focus-visible {
		outline: 3px solid var(--acc); /* raw-ok: the focus ring's width, as every kit control */
		outline-offset: 2px; /* raw-ok: the ring sits just outside the tile */
	}
	.note {
		margin: 0;
		padding: var(--s-3) 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.credit {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
		letter-spacing: var(--track-caps);
		text-transform: uppercase;
	}
	@media (pointer: coarse) {
		.star,
		.back {
			min-width: var(--tap);
			min-height: var(--tap);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.tile {
			transition: none;
		}
	}
</style>
