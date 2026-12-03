<script lang="ts">
	// The guide tree: every guide as a link, branches that open and close. The branch holding
	// the current guide starts open. Top-level sections carry their icon. Long titles stop at
	// two lines (the full title is in the link and its tooltip). With `headings`, the current
	// guide's headings are listed under its row with the current one marked (the wide-screen
	// "On this page"). Used in the wide sidebar and in the phone "All guides" sheet.
	import Icon from '../Icon.svelte';
	import SectionIcon from './SectionIcon.svelte';
	import { openIds } from '#lib/wiki/reader.js';
	import { sectionOf } from '#lib/wiki/sections.js';
	import type { DocHeading } from '#lib/editor/types.js';
	import type { WikiTreeNode } from '#lib/wiki/types.js';
	import { wikiUi } from './wiki-ui.svelte.js';

	let {
		tree,
		currentId = null,
		headings = []
	}: { tree: WikiTreeNode[]; currentId?: string | null; headings?: DocHeading[] } = $props();

	let open = $state<Record<string, boolean>>({});
	const toc = $derived(headings.filter((h) => h.level === 2));

	// Navigating to a guide opens the branches above it (and leaves the rest as they were).
	$effect(() => {
		if (!currentId) return;
		const ids = openIds(tree, currentId);
		const next = { ...open };
		let changed = false;
		for (const id of ids) {
			if (!next[id]) {
				next[id] = true;
				changed = true;
			}
		}
		if (changed) open = next;
	});
</script>

{#snippet branch(nodes: WikiTreeNode[], depth: number)}
	<ul class="t" class:root={depth === 0}>
		{#each nodes as n (n.id)}
			{@const on = n.id === currentId}
			<li>
				<div class="r" class:on class:top={depth === 0}>
					{#if n.children.length}
						<button
							type="button"
							class="tog"
							aria-expanded={!!open[n.id]}
							onclick={() => (open[n.id] = !open[n.id])}
						>
							<span class="chev" class:down={open[n.id]}><Icon name="chevron" size={18} /></span>
							<span class="visually-hidden">
								{open[n.id] ? 'Hide' : 'Show'} the guides under {n.title}
							</span>
						</button>
					{:else}
						<span class="tog gap" aria-hidden="true"></span>
					{/if}
					<a href="/wiki/{n.slug}" class="a" title={n.title} aria-current={on ? 'page' : undefined}>
						{#if depth === 0}<SectionIcon look={sectionOf(n)} size="sm" />{/if}
						<span class="txt">{n.title}</span>
					</a>
				</div>
				{#if on && toc.length > 1}
					<ul class="tree-toc" aria-label="On this page">
						{#each toc as h (h.id)}
							{@const here = wikiUi.activeHeading === h.id}
							<li>
								<a href="#{h.id}" class:here aria-current={here ? 'location' : undefined}>
									<span class="txt">{h.text}</span>
								</a>
							</li>
						{/each}
					</ul>
				{/if}
				{#if n.children.length && open[n.id]}
					{@render branch(n.children, depth + 1)}
				{/if}
			</li>
		{/each}
	</ul>
{/snippet}

<nav aria-label="All guides" class="tree">
	{@render branch(tree, 0)}
</nav>

<style>
	.t {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: var(--s-h);
	}
	.t:not(.root) {
		margin: var(--s-h) 0 var(--s-2) var(--s-8);
		padding-left: var(--s-1);
		border-left: 1px solid var(--ln);
	}
	.r {
		position: relative;
		display: flex;
		align-items: center;
		min-height: var(--tap);
		border-radius: var(--r-sm);
		transition: background-color var(--dur-1) var(--press);
	}
	@media (hover: hover) {
		.r:hover {
			background: var(--sf2);
		}
	}
	.r.on {
		background: var(--accbg);
		box-shadow: inset 3px 0 0 var(--sky);
	}
	.tog {
		flex-shrink: 0;
		width: 30px;
		height: var(--tap);
		display: grid;
		place-items: center;
		border: 0;
		background: transparent;
		color: var(--ink3);
		border-radius: var(--r-sm);
		cursor: pointer;
	}
	.t:not(.root) .tog {
		width: 26px;
	}
	.gap {
		cursor: default;
	}
	.chev {
		display: flex;
		transition: transform var(--dur-2) var(--ease-out);
	}
	.chev.down {
		transform: rotate(90deg);
	}
	.a {
		flex: 1;
		min-width: 0;
		display: flex;
		align-items: center;
		gap: var(--s-3);
		min-height: var(--tap);
		padding: var(--s-1h) var(--s-3) var(--s-1h) var(--s-h);
		color: var(--ink);
		font-size: var(--t-base);
		line-height: var(--lh-snug);
		font-weight: var(--w-medium);
		text-decoration: none;
	}
	.top .a {
		font-weight: var(--w-semi);
	}
	/* Two lines at most; the full title is in the tooltip and read out in full. */
	.txt {
		min-width: 0;
		display: -webkit-box;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		overflow: hidden;
		overflow-wrap: anywhere;
	}
	.on .a {
		color: var(--acc);
		font-weight: var(--w-bold);
	}
	.a:focus-visible,
	.tog:focus-visible,
	.tree-toc a:focus-visible {
		outline: 3px solid var(--sky);
		outline-offset: -3px;
	}

	/* The current guide's headings, under its row (wide screens without the rail). */
	.tree-toc {
		list-style: none;
		margin: var(--s-h) 0 var(--s-2) var(--s-8);
		padding: 0;
		display: flex;
		flex-direction: column;
	}
	.tree-toc a {
		display: flex;
		align-items: center;
		min-height: var(--tap);
		padding: var(--s-1) var(--s-3);
		border-left: 3px solid var(--ln);
		color: var(--ink2);
		font-size: var(--t-sm);
		line-height: var(--lh-snug);
		font-weight: var(--w-medium);
		text-decoration: none;
		transition:
			color var(--dur-1) var(--press),
			border-color var(--dur-1) var(--press);
	}
	.tree-toc a:hover {
		color: var(--acc);
	}
	.tree-toc a.here {
		border-left-color: var(--sky);
		color: var(--ink);
		font-weight: var(--w-bold);
	}
	@media (prefers-reduced-motion: reduce) {
		.chev,
		.tree-toc a {
			transition: none;
		}
	}
</style>
