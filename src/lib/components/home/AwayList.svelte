<script lang="ts">
	// The person's own days away in words, under the month, each with "Take back" (docs/REFERENCE.md
	// "Away dates on My Schedule"). Each reason says who sees
	// it: one written before leaders could read them, or by someone under 18, is theirs alone.
	import type { AwayItem } from '#lib/away-days.js';
	import HomeSection from './HomeSection.svelte';

	let {
		items,
		busy,
		ontakeback
	}: { items: AwayItem[]; busy: boolean; ontakeback: (i: AwayItem) => void } = $props();

	const LIST = 4;
	let all = $state(false);
	const shown = $derived(all ? items : items.slice(0, LIST));
</script>

<HomeSection title="Your days away">
	<ul class="rows">
		{#each shown as i (i.key)}
			<li>
				<span class="what">
					<span>{i.what}</span>
					{#if i.reason}
						<span class="soft">
							{i.reason}
							({i.leadersSee ? 'your leaders see this' : 'only you see this'})
						</span>
					{/if}
					{#if i.waiting}<span class="soft">Saved. Not on the rota yet.</span>{/if}
				</span>
				<button type="button" class="act" disabled={busy} onclick={() => ontakeback(i)}>
					Take back<span class="visually-hidden"> {i.what}</span>
				</button>
			</li>
		{/each}
	</ul>
	{#if items.length > LIST}
		<button type="button" class="act more" aria-expanded={all} onclick={() => (all = !all)}>
			{all ? 'Show fewer' : `Show all ${items.length}`}
		</button>
	{/if}
</HomeSection>

<style>
	.rows {
		list-style: none;
		margin: 0;
		padding: 0;
		background: var(--sf);
		border-radius: var(--r-lg);
		box-shadow: var(--ring);
	}
	li {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-3);
		padding: var(--s-1) var(--s-4);
	}
	li + li {
		border-top: var(--ring-w-1) solid var(--ln);
	}
	.what {
		display: flex;
		flex-direction: column;
		min-width: 0;
		overflow-wrap: anywhere;
	}
	.soft {
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	.act {
		all: unset;
		box-sizing: border-box;
		cursor: pointer;
		display: inline-flex;
		align-items: center;
		flex: none;
		min-height: var(--tap);
		font-size: var(--t-sm);
		color: var(--acc);
		white-space: nowrap;
		border-radius: var(--r-xs);
	}
	.act:hover {
		text-decoration: underline;
	}
	.act:focus-visible {
		outline: var(--ring-w-2) solid var(--acc);
		outline-offset: var(--ring-w-2);
	}
	.act:disabled {
		opacity: 0.6;
		cursor: default;
	}
	.more {
		align-self: flex-start;
		padding-inline: var(--s-1);
	}
</style>
