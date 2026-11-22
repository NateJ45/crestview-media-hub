<script lang="ts">
	// The picture variant of a content list: a grid of tiles, each one link to the picture's
	// page, with the description, a worded release chip and a line of facts. Same header and
	// toolbar as the other lists (ContentList `grid`).
	import type { Snippet } from 'svelte';

	type Item = {
		id: string;
		href: string;
		image: { src: string; alt: string; width: number; height: number; objectPosition?: string };
	};

	let {
		items,
		chip,
		facts
	}: {
		items: Item[];
		/** The release chip, drawn under the description. */
		chip?: Snippet<[Item]>;
		/** Plain lines at the foot of the tile. */
		facts?: Snippet<[Item]>;
	} = $props();
</script>

<ul class="grid">
	{#each items as m (m.id)}
		<li>
			<a class="tile" href={m.href}>
				<img
					src={m.image.src}
					alt=""
					width={m.image.width}
					height={m.image.height}
					loading="lazy"
					style:object-position={m.image.objectPosition}
				/>
				<span class="words">
					<span class="alt">{m.image.alt}</span>
					{#if chip}<span class="chip">{@render chip(m)}</span>{/if}
					{#if facts}<span class="facts">{@render facts(m)}</span>{/if}
				</span>
			</a>
		</li>
	{/each}
</ul>

<style>
	.grid {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: var(--gutter);
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 260px), 1fr));
	}
	.tile {
		display: grid;
		grid-template-rows: auto 1fr;
		height: 100%;
		border: 1px solid var(--ln);
		border-radius: var(--r-lg);
		overflow: hidden;
		color: inherit;
		text-decoration: none;
		background: var(--sf);
		transition:
			transform var(--dur-1) var(--ease-out),
			box-shadow var(--dur-1) var(--ease-out);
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
	img {
		width: 100%;
		height: auto;
		aspect-ratio: 3 / 2;
		object-fit: cover;
		background: var(--sf2);
	}
	.words {
		display: grid;
		align-content: start;
		gap: var(--s-2);
		padding: var(--s-3) var(--s-4) var(--s-4);
	}
	.alt {
		font-weight: 700;
		display: -webkit-box;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		-webkit-box-orient: vertical;
		overflow: hidden;
	}
	.facts {
		display: grid;
		gap: var(--s-1);
		color: var(--ink2);
		font-size: var(--t-sm);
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
