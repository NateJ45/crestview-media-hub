<script lang="ts">
	// "Kit out" on the Gear list (docs/DESIGN.md "Kit bag"): Creative items only, one row each
	// with who has it and the day it is due back, in plain words (a due day that has passed is
	// still just words, never red). With nothing out it says so in one calm line. Hidden when
	// there is no photo or video kit at all.
	import { gearHref, type GearItem } from '#lib/gear.js';
	import { loanWords, type KitLoan } from '#lib/kit.js';
	import GearTile from './GearTile.svelte';

	let {
		items,
		loans,
		today
	}: {
		/** The photo and video items only. */
		items: GearItem[];
		loans: Record<string, KitLoan>;
		today: string;
	} = $props();

	const out = $derived(items.filter((i) => loans[i.id]));
	const home = $derived(items.length - out.length);
</script>

{#if items.length}
	<section class="strip" class:none={!out.length} data-tour="kit-out" aria-labelledby="kit-out-h">
		<header>
			<h2 id="kit-out-h">Kit out</h2>
			<p>
				{out.length ? `${out.length} out, ${home} in the cupboard` : 'All of it is in the cupboard'}
			</p>
		</header>
		{#if out.length}
			<ul>
				{#each out as i (i.id)}
					<li>
						<a href={gearHref(i.id)}>
							<GearTile plain kind={i.kind} job={i.job} size={40} />
							<span class="name">{i.name}</span>
							<span class="when">{loanWords(loans[i.id], today)}</span>
						</a>
					</li>
				{/each}
			</ul>
		{/if}
	</section>
{/if}

<style>
	.strip {
		display: grid;
		gap: var(--s-2);
		padding: var(--s-3) var(--s-4);
		border-radius: var(--r-lg);
		background: var(--sf);
		box-shadow: inset 0 0 0 var(--ring-w-1) var(--bd);
	}
	/* Nothing out: one quiet line, no card. */
	.none {
		padding: 0 var(--s-1);
		background: none;
		box-shadow: none;
	}
	header {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: var(--s-1) var(--s-3);
	}
	h2 {
		margin: 0;
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
		color: var(--ink2);
		text-transform: uppercase;
		letter-spacing: var(--track-caps);
	}
	header p {
		margin: 0;
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	ul {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: 0 var(--s-6);
		grid-template-columns: repeat(auto-fill, minmax(18rem, 1fr));
	}
	a {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		grid-template-areas: 'tile name' 'tile when';
		column-gap: var(--s-3);
		align-items: center;
		min-height: 3rem;
		padding: var(--s-2) 0;
		color: inherit;
		text-decoration: none;
		transition: background-color var(--dur-1) var(--ease-out);
	}
	a :global(.tile) {
		grid-area: tile;
	}
	.name {
		grid-area: name;
		font-weight: var(--w-semi);
		overflow-wrap: anywhere;
	}
	.when {
		grid-area: when;
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	a:hover .name {
		text-decoration: underline;
	}
	a:focus-visible {
		outline: var(--ring-w-3) solid var(--acc);
		outline-offset: var(--ring-w-1);
	}
</style>
