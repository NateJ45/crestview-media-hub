<script lang="ts">
	// The badges you have earned, newest first, as one row of emblems with their names. Only earned
	// ones: nothing grey, no locks. On a phone the row scrolls sideways; it is a focusable region so
	// the keyboard can scroll it, and each emblem is a button that opens the full set on that badge.
	// Your own badges only.
	import BadgeEmblem from './BadgeEmblem.svelte';
	import { BADGES, TIERS } from '#lib/badges.js';

	let { earned, onpick }: { earned: string[]; onpick: (id: string) => void } = $props();
	const items = $derived(BADGES.filter((b) => earned.includes(b.id)).reverse());
</script>

{#if items.length}
	<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
	<ul class="row" aria-label="Badges you have earned" tabindex="0">
		{#each items as b (b.id)}
			<li>
				<button
					type="button"
					aria-label="{b.name}, {TIERS[b.tier].label}, earned. Open the badge list"
					onclick={() => onpick(b.id)}
				>
					<BadgeEmblem badge={b} state="earned" size={48} />
					<span class="nm">{b.name}</span>
				</button>
			</li>
		{/each}
	</ul>
{/if}

<style>
	.row {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-1) var(--s-2);
	}
	@media (max-width: 719.98px) {
		.row {
			flex-wrap: nowrap;
			overflow-x: auto;
			scrollbar-width: none;
			mask-image: linear-gradient(to right, #000 calc(100% - 24px), transparent);
		}
	}
	.row:focus-visible {
		outline: 3px solid var(--sky);
		outline-offset: 2px;
		border-radius: var(--r-sm);
	}
	li {
		flex: 0 0 auto;
	}
	button {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: var(--s-h);
		width: 5.4rem;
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
