<script lang="ts">
	// GIF search inside the GIF sheet (docs/CHAT-PLAN.md step 6): type a word, pick from a grid of
	// results, and it posts. No words shows what is trending. Every request goes to our own
	// /my/chat/gifs (rated G on the server); this component never talks to Giphy. Arrow keys move
	// through the grid, Down from the search box enters it, Up from the first row goes back.
	// The attribution Giphy requires sits at the foot.
	import { onDestroy, onMount, tick } from 'svelte';
	import type { GifHit } from '#lib/giphy.js';
	import Field from '../ui/Field.svelte';
	import GiphyGif from './GiphyGif.svelte';

	let { onpick }: { onpick: (ref: string) => void } = $props();

	const uid = $props.id();
	let q = $state('');
	let hits = $state<GifHit[]>([]);
	let next = $state<number | null>(null);
	let busy = $state(false);
	let message = $state('');
	let focusAt = $state(0);
	let grid = $state<HTMLElement>();
	let timer: ReturnType<typeof setTimeout> | undefined;
	let run = 0;

	async function load(offset: number) {
		const mine = ++run;
		busy = true;
		message = '';
		try {
			const res = await fetch(`/my/chat/gifs?q=${encodeURIComponent(q.trim())}&offset=${offset}`, {
				headers: { accept: 'application/json' }
			});
			const body = (await res.json().catch(() => ({}))) as {
				hits?: GifHit[];
				next?: number | null;
				message?: string;
			};
			if (mine !== run) return;
			if (!res.ok || !body.hits) {
				message = body.message ?? 'GIF search is not available right now.';
				if (!offset) hits = [];
				return;
			}
			hits = offset ? [...hits, ...body.hits] : body.hits;
			next = body.next ?? null;
			if (!body.hits.length && !offset) message = 'No GIFs found. Try another word.';
		} catch {
			if (mine === run) message = 'Could not reach GIF search. Check the connection and try again.';
		} finally {
			if (mine === run) busy = false;
		}
	}

	function typed() {
		clearTimeout(timer);
		timer = setTimeout(() => {
			focusAt = 0;
			void load(0);
		}, 400);
	}

	onMount(() => void load(0));
	onDestroy(() => clearTimeout(timer));

	const tiles = () => [...(grid?.querySelectorAll<HTMLButtonElement>('button.tile') ?? [])];

	async function go(i: number) {
		focusAt = i;
		await tick();
		tiles()[i]?.focus();
	}

	/** How many tiles share the first row: the grid's column count right now. */
	function columns(): number {
		const t = tiles();
		if (!t.length) return 1;
		return Math.max(1, t.filter((b) => b.offsetTop === t[0].offsetTop).length);
	}

	function key(e: KeyboardEvent, i: number) {
		const n = tiles().length;
		const c = columns();
		const to = (j: number) => {
			e.preventDefault();
			void go(Math.min(n - 1, Math.max(0, j)));
		};
		if (e.key === 'ArrowRight') to(i + 1);
		else if (e.key === 'ArrowLeft') to(i - 1);
		else if (e.key === 'ArrowDown') to(i + c);
		else if (e.key === 'ArrowUp') {
			if (i < c) {
				e.preventDefault();
				document.getElementById(`${uid}-q`)?.focus();
			} else to(i - c);
		} else if (e.key === 'Home') to(0);
		else if (e.key === 'End') to(n - 1);
	}

	function fromSearch(e: KeyboardEvent) {
		if (e.key === 'ArrowDown' && hits.length) {
			e.preventDefault();
			void go(0);
		}
	}
</script>

<div class="search">
	<!-- svelte-ignore a11y_no_static_element_interactions -->
	<div onkeydown={fromSearch}>
		<Field
			id="{uid}-q"
			label="Search GIFs"
			type="search"
			bind:value={q}
			oninput={typed}
			maxlength={50}
			placeholder="Search GIFs"
			hint="The words you type go to Giphy. Results are G rated."
		/>
	</div>
	<p class="status" role="status" aria-live="polite">
		{#if busy && !hits.length}Searching{:else if message}{message}{:else if hits.length}{hits.length}
			GIFs. Use the arrow keys to move, Enter to send.{/if}
	</p>
	{#if hits.length}
		<ul class="grid" bind:this={grid} aria-label="GIF results">
			{#each hits as h, i (h.id)}
				<li>
					<button
						type="button"
						class="tile"
						aria-label={h.title}
						tabindex={i === focusAt ? 0 : -1}
						onfocus={() => (focusAt = i)}
						onkeydown={(e) => key(e, i)}
						onclick={() => onpick(h.ref)}
					>
						<GiphyGif
							src={h.preview}
							width={h.width}
							height={h.height}
							alt={h.title}
							still
							controls={false}
							fill
						/>
					</button>
				</li>
			{/each}
		</ul>
		{#if next !== null}
			<button type="button" class="more" disabled={busy} onclick={() => load(next ?? 0)}>
				{busy ? 'Loading' : 'Show more'}
			</button>
		{/if}
	{/if}
	<p class="credit">Powered by GIPHY</p>
</div>

<style>
	.search {
		display: grid;
		gap: var(--s-2);
	}
	.status {
		margin: 0;
		min-height: 1lh;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.grid {
		columns: 2;
		column-gap: var(--s-2);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	@media (min-width: 640px) {
		.grid {
			columns: 3;
		}
	}
	.grid li {
		break-inside: avoid;
		margin-bottom: var(--s-2);
	}
	.tile {
		display: block;
		width: 100%;
		min-height: var(--icon-btn);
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
	.more {
		min-height: var(--icon-btn);
		padding: 0 var(--s-3);
		border: 0;
		border-radius: var(--r-xs);
		background: var(--sf2);
		box-shadow: var(--ring);
		color: var(--ink);
		font: inherit;
		font-size: var(--t-sm);
		cursor: pointer;
	}
	.more:focus-visible {
		outline: 3px solid var(--acc); /* raw-ok: the focus ring's width, as every kit control */
		outline-offset: 2px; /* raw-ok: the ring sits just outside the control */
	}
	.credit {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
		letter-spacing: var(--track-caps);
		text-transform: uppercase;
	}
	@media (prefers-reduced-motion: reduce) {
		.tile {
			transition: none;
		}
	}
</style>
