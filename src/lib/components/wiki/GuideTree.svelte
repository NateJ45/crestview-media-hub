<script lang="ts">
	// The guide tree: every guide as a link, branches that open and close. The branch holding
	// the current guide starts open. Used in the wide sidebar and in the phone "All guides" sheet.
	import Icon from '../Icon.svelte';
	import { openIds } from '#lib/wiki/reader.js';
	import type { WikiTreeNode } from '#lib/wiki/types.js';

	let { tree, currentId = null }: { tree: WikiTreeNode[]; currentId?: string | null } = $props();

	let open = $state<Record<string, boolean>>({});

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
				<div class="r" class:on>
					{#if n.children.length}
						<button
							type="button"
							class="tog"
							aria-expanded={!!open[n.id]}
							onclick={() => (open[n.id] = !open[n.id])}
						>
							<span class="chev" class:down={open[n.id]}><Icon name="chevron" size={20} /></span>
							<span class="visually-hidden">
								{open[n.id] ? 'Hide' : 'Show'} the guides under {n.title}
							</span>
						</button>
					{:else}
						<span class="tog gap" aria-hidden="true"></span>
					{/if}
					<a href="/wiki/{n.slug}" class="a" aria-current={on ? 'page' : undefined}>{n.title}</a>
				</div>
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
	}
	.t:not(.root) {
		margin-left: 22px;
		padding-left: var(--s-2);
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
	.r:hover {
		background: var(--sf2);
	}
	.r.on {
		background: var(--accbg);
		box-shadow: inset 4px 0 0 var(--sky);
	}
	.tog {
		flex-shrink: 0;
		width: var(--tap);
		height: var(--tap);
		display: grid;
		place-items: center;
		border: 0;
		background: transparent;
		color: var(--ink2);
		border-radius: var(--r-sm);
		cursor: pointer;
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
		min-height: var(--tap);
		padding: var(--s-1) var(--s-3) var(--s-1) 0;
		color: var(--ink);
		font-size: 17px;
		line-height: 1.3;
		font-weight: 600;
		text-decoration: none;
		overflow-wrap: anywhere;
	}
	.on .a {
		color: var(--acc);
		font-weight: 700;
	}
	.a:focus-visible,
	.tog:focus-visible {
		outline: 3px solid var(--sky);
		outline-offset: -3px;
	}
	@media (prefers-reduced-motion: reduce) {
		.chev {
			transition: none;
		}
	}
</style>
