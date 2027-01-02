<script lang="ts">
	// One row of `QuickRows`: the name at the left, its quick control at the right. Too narrow for
	// both, the control drops under the name; with `pick` a phone gives it the whole second line, so
	// three choices are a third each. `below` opens something in the same row (a question to answer
	// before the change is made).
	import type { Snippet } from 'svelte';
	import IconTile from './IconTile.svelte';

	type Tile = import('svelte').ComponentProps<typeof IconTile>;

	let {
		label,
		id,
		href,
		tile,
		pick = false,
		sub,
		below,
		children
	}: {
		label: string;
		/** The control's id, when it has one box to name (a `QuickSelect`). */
		id?: string;
		/** The name opens something (a person's own panel). */
		href?: string;
		/** A small tile before the name (a job's icon and colour). */
		tile?: Pick<Tile, 'icon' | 'hue'>;
		/** The control is a `QuickPick` of three: its own line on a phone. */
		pick?: boolean;
		/** One quiet line under the name. */
		sub?: Snippet;
		below?: Snippet;
		children: Snippet;
	} = $props();
</script>

<li class:pick>
	<span class="what">
		{#if tile}<IconTile {...tile} size="sm" />{/if}
		<span class="words">
			{#if href}
				<a class="nm tap-hit" {href}>{label}</a>
			{:else if id}
				<label class="nm" for={id}>{label}</label>
			{:else}
				<span class="nm">{label}</span>
			{/if}
			{#if sub}<span class="sub">{@render sub()}</span>{/if}
		</span>
	</span>
	{@render children()}
	{@render below?.()}
</li>

<style>
	li {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-2) var(--s-3);
		min-height: var(--row-list);
		padding: var(--s-2) var(--s-3);
	}
	li + :global(li) {
		border-top: 1px solid var(--ln);
	}
	.what {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		min-width: 0;
	}
	.pick .what {
		flex: 1 1 8rem;
	}
	.words {
		display: grid;
		min-width: 0;
	}
	.nm {
		color: inherit;
		font-weight: var(--w-medium);
		overflow-wrap: anywhere;
		text-decoration: none;
	}
	a.nm:hover {
		text-decoration: underline;
	}
	.sub {
		color: var(--ink3);
		font-size: var(--t-sm);
		overflow-wrap: anywhere;
	}
	.sub :global(a) {
		font-weight: var(--w-semi);
	}
	@media (max-width: 479.98px) {
		.pick > :global(.qp) {
			display: flex;
			flex-basis: 100%;
		}
	}
</style>
