<script lang="ts">
	// "Add a section": every block type as a card with its drawn picture, its name and one line
	// on what it is for, grouped by what a leader is reaching for (words, pictures, things that
	// fill themselves in, forms). A find field narrows the cards; one press adds the block.
	import { BLOCKS, BLOCK_TYPES } from '#lib/blocks/registry.js';
	import { BLOCK_PICTURES, PICTURE_GROUPS } from '#lib/blocks/picture.js';
	import type { BlockType } from '#lib/blocks/types.js';
	import { EmptyState } from '#lib/components/ui/index.js';
	import Icon from '#lib/components/Icon.svelte';
	import BlockGlyph from './BlockGlyph.svelte';

	let { onpick }: { onpick: (type: BlockType) => void } = $props();

	let q = $state('');
	const needle = $derived(q.trim().toLowerCase());
	const groups = $derived(
		PICTURE_GROUPS.map((g) => ({
			...g,
			types: BLOCK_TYPES.filter(
				(t) =>
					BLOCK_PICTURES[t].group === g.id &&
					(!needle || `${BLOCKS[t].label} ${BLOCKS[t].help}`.toLowerCase().includes(needle))
			)
		})).filter((g) => g.types.length)
	);
</script>

<div class="bp">
	<label class="find">
		<span class="visually-hidden">Find a kind of section</span>
		<Icon name="search" size={18} />
		<input type="search" placeholder="Find a kind of section" autocomplete="off" bind:value={q} />
	</label>
	{#each groups as g (g.id)}
		<section aria-labelledby="bp-{g.id}">
			<h3 id="bp-{g.id}">{g.label}</h3>
			<p class="gh">{g.help}</p>
			<ul>
				{#each g.types as t (t)}
					<li>
						<button type="button" class="card" onclick={() => onpick(t)}>
							<BlockGlyph type={t} size="lg" />
							<span class="l">{BLOCKS[t].label}</span>
							<span class="h">{BLOCKS[t].help}</span>
						</button>
					</li>
				{/each}
			</ul>
		</section>
	{:else}
		<EmptyState kind="filtered" title="No kind of section matches" onclear={() => (q = '')} />
	{/each}
</div>

<style>
	.bp {
		display: grid;
		gap: var(--s-5);
	}
	.find {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		min-height: var(--btn-h);
		padding: 0 var(--s-3);
		border-radius: var(--r-sm);
		background: var(--sf2);
		color: var(--ink3);
	}
	.find:focus-within {
		outline: 2px solid var(--acc);
	}
	.find input {
		flex: 1;
		min-width: 0;
		border: 0;
		outline: 0;
		background: transparent;
		color: var(--ink);
		font: inherit;
	}
	h3 {
		margin: 0;
		font-size: var(--t-base);
		font-weight: var(--w-semi);
	}
	.gh {
		margin: var(--s-h) 0 var(--s-3);
		font-size: var(--t-sm);
		color: var(--ink3);
	}
	ul {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(9.5rem, 1fr));
		gap: var(--s-3);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.card {
		display: grid;
		gap: var(--s-1);
		align-content: start;
		width: 100%;
		height: 100%;
		padding: var(--s-2);
		border: 0;
		border-radius: var(--r-sm);
		background: var(--card);
		box-shadow: inset 0 0 0 var(--ring-w-1) var(--ln);
		color: var(--ink);
		font: inherit;
		text-align: left;
		cursor: pointer;
		transition:
			box-shadow var(--dur-1) var(--ease-out),
			transform var(--dur-1) var(--press);
	}
	.card:hover {
		box-shadow: inset 0 0 0 var(--ring-w-2) var(--acc);
	}
	.card:active {
		transform: scale(0.98); /* raw-ok: the press, as on Button */
	}
	.card:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 2px;
	}
	.l {
		margin-top: var(--s-1);
		font-weight: var(--w-semi);
	}
	.h {
		display: -webkit-box;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 3;
		line-clamp: 3;
		overflow: hidden;
		font-size: var(--t-sm);
		color: var(--ink3);
	}
	@media (prefers-reduced-motion: reduce) {
		.card {
			transition: none;
		}
		.card:active {
			transform: none;
		}
	}
</style>
