<script lang="ts">
	// The badges you have earned, newest first, as emblems with their names. Only earned ones: nothing
	// grey, no locks. Whole rows by the room there is (two of three on a phone, two of six, one of
	// twelve); the card's "See all" has the rest. Each emblem is a button that opens the full set on
	// that badge. Ones not seen before lead, marked "New" for this visit. Your own badges only.
	import BadgeEmblem from './BadgeEmblem.svelte';
	import { BADGES, TIERS } from '#lib/badges.js';

	let {
		earned,
		fresh = [],
		onpick
	}: { earned: string[]; fresh?: string[]; onpick: (id: string) => void } = $props();
	const items = $derived(
		BADGES.filter((b) => earned.includes(b.id))
			.reverse()
			.sort((a, b) => Number(fresh.includes(b.id)) - Number(fresh.includes(a.id)))
	);
</script>

{#if items.length}
	<div class="shelf">
		<ul class="row" aria-label="Badges you have earned">
			{#each items as b (b.id)}
				<li>
					<!-- The words in the order they are drawn: "New", then the name (WCAG 2.5.3). -->
					<button
						type="button"
						aria-label="{fresh.includes(b.id) ? 'New: ' : ''}{b.name}, {TIERS[b.tier]
							.label}, earned. Open the badge list"
						onclick={() => onpick(b.id)}
					>
						<BadgeEmblem badge={b} state="earned" size={48} />
						{#if fresh.includes(b.id)}<span class="new">New</span>{/if}
						<span class="nm">{b.name}</span>
					</button>
				</li>
			{/each}
		</ul>
	</div>
{/if}

<style>
	.shelf {
		container: badges / inline-size;
	}
	.row {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: var(--s-1) var(--s-2);
	}
	li:nth-child(n + 7) {
		display: none;
	}
	@container badges (min-width: 32rem) {
		.row {
			grid-template-columns: repeat(6, minmax(0, 1fr));
		}
		li:nth-child(-n + 12) {
			display: block;
		}
	}
	@container badges (min-width: 62rem) {
		.row {
			grid-template-columns: repeat(12, minmax(0, 1fr));
		}
	}
	button {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: var(--s-h);
		width: 100%;
		min-height: 44px;
		padding: var(--s-1);
		border: 0;
		border-radius: var(--r-sm);
		background: transparent;
		color: var(--ink);
		font: inherit;
		cursor: pointer;
		transition: background var(--dur-1) var(--ease-out);
	}
	button:hover {
		background: var(--sf2);
	}
	button:focus-visible {
		outline: 3px solid var(--sky);
		outline-offset: 1px;
	}
	.new {
		padding: 0 var(--s-2);
		border-radius: var(--r-pill);
		background: var(--skybg);
		color: var(--acc);
		font-size: var(--t-xs);
		font-weight: var(--w-bold);
	}
	.nm {
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
		line-height: var(--lh-tight);
		text-align: center;
		display: -webkit-box;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		-webkit-box-orient: vertical;
		overflow: hidden;
		min-height: 2.3em;
	}
	@media (prefers-reduced-motion: reduce) {
		button {
			transition: none;
		}
	}
</style>
