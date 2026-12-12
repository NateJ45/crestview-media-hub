<script lang="ts">
	// The public pages as cards (DESIGN.md "Public pages list"): five pages are a shelf, not a
	// table. Each card shows the page's outline (the drawn picture of its first sections, in
	// order), its name and address, where it stands in one chip and one line, and two worded
	// ways in: the whole card opens the editor, "See it live" opens the page itself.
	import Icon from '#lib/components/Icon.svelte';
	import { Badge } from '#lib/components/ui/index.js';
	import type { BlockType } from '#lib/blocks/types.js';
	import BlockGlyph from './BlockGlyph.svelte';

	type Tone = 'neutral' | 'info' | 'ok' | 'warn';
	export type PageCard = {
		slug: string;
		label: string;
		/** Its public address ("/watch"). */
		path: string;
		/** The block types visitors see, top to bottom. */
		outline: BlockType[];
		state: { label: string; tone: Tone };
		/** One line under the name: who changed it last, or that nobody has. */
		line: string;
		/** A planned publish, in words ("Goes live Sunday, January 10 at 9:00 AM"). */
		planned?: string | null;
	};

	let { pages, tour }: { pages: PageCard[]; tour?: string } = $props();

	/** How many pictures fit a card before "+3". */
	const SHOWN = 6;
	const count = (n: number) => `${n} section${n === 1 ? '' : 's'}`;
</script>

<ul class="pc" data-tour={tour}>
	{#each pages as p (p.slug)}
		{@const more = p.outline.length - SHOWN}
		<li>
			<div class="outline" aria-hidden="true">
				{#each p.outline.slice(0, SHOWN) as type, i (i)}
					<BlockGlyph {type} />
				{/each}
				{#if more > 0}<span class="more">+{more}</span>{/if}
			</div>
			<div class="what">
				<h2>
					<a class="open tap-hit" href="/admin/pages/{p.slug}">
						{p.label}<span class="visually-hidden">. Edit this page.</span>
					</a>
				</h2>
				<Badge tone={p.state.tone}>{p.state.label}</Badge>
			</div>
			<p class="addr">
				<span class="path">{p.path}</span>
				<span aria-hidden="true">·</span>
				{count(p.outline.length)}
			</p>
			<p class="line">{p.line}</p>
			{#if p.planned}
				<p class="line plan"><Icon name="clock" size={14} />{p.planned}</p>
			{/if}
			<div class="foot">
				<span class="edit" aria-hidden="true">Edit page<Icon name="arrow-right" size={16} /></span>
				<a class="live" href={p.path} target="_blank" rel="noopener">
					See it live<Icon name="external" size={14} />
					<span class="visually-hidden">: {p.label}, in a new tab</span>
				</a>
			</div>
		</li>
	{/each}
</ul>

<style>
	.pc {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 19rem), 1fr));
		gap: var(--gutter);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li {
		position: relative;
		display: flex;
		flex-direction: column;
		gap: var(--s-1);
		min-width: 0;
		padding: var(--s-4);
		border-radius: var(--r-lg);
		background: var(--sf);
		box-shadow: var(--elev-flat);
		transition:
			box-shadow var(--dur-2) var(--press),
			transform var(--dur-2) var(--press);
	}
	li:hover {
		box-shadow: var(--elev-raised);
	}
	li:active {
		transform: translateY(var(--ring-w-1));
	}
	li:has(.open:focus-visible) {
		outline: var(--ring-w-3) solid var(--acc);
		outline-offset: var(--ring-w-2);
	}
	.outline {
		display: flex;
		align-items: center;
		gap: var(--s-1);
		min-width: 0;
		margin: calc(-1 * var(--s-4)) calc(-1 * var(--s-4)) var(--s-3);
		padding: var(--s-4);
		border-bottom: 1px solid var(--ln);
		border-radius: var(--r-lg) var(--r-lg) 0 0;
		background: var(--sf2);
		overflow: hidden;
	}
	.more {
		flex: none;
		padding-left: var(--s-1);
		color: var(--ink3);
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
		font-variant-numeric: tabular-nums;
	}
	.what {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-2);
		min-width: 0;
	}
	h2 {
		min-width: 0;
		margin: 0;
		font-size: var(--t-md);
		font-weight: var(--w-semi);
		line-height: var(--lh-tight);
	}
	/* The whole card is the link: its hit area is stretched over the card. */
	.open {
		color: var(--ink);
		text-decoration: none;
		outline: none;
	}
	.open::after {
		content: '';
		position: absolute;
		inset: 0;
		border-radius: inherit;
	}
	.addr,
	.line {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
		line-height: var(--lh-snug);
	}
	.addr {
		color: var(--ink3);
		font-variant-numeric: tabular-nums;
	}
	.path {
		font-family: var(--mono);
	}
	.line {
		margin-top: var(--s-2);
	}
	.plan {
		display: flex;
		align-items: center;
		gap: var(--s-1);
		margin-top: 0;
	}
	.foot {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-2);
		margin-top: auto;
		padding-top: var(--s-3);
	}
	.edit,
	.live {
		display: inline-flex;
		align-items: center;
		gap: var(--s-1);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
	}
	.edit {
		color: var(--acc);
	}
	.live {
		position: relative; /* above the card's stretched link */
		min-height: var(--tap);
		margin: calc(-1 * var(--s-2)) calc(-1 * var(--s-2)) calc(-1 * var(--s-2)) 0;
		padding: 0 var(--s-2);
		border-radius: var(--r-sm);
		color: var(--ink2);
		text-decoration: none;
	}
	.live:hover {
		background: var(--sf2);
		color: var(--ink);
	}
	@media (prefers-reduced-motion: reduce) {
		li {
			transition: none;
		}
		li:active {
			transform: none;
		}
	}
</style>
