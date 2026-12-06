<script lang="ts">
	// The results page's filters from 1024px (2026-12-05 polish, after the "Filter by" columns of
	// course and docs search): one quiet column beside the results, each filter a heading and a
	// short list of links with their counts, the chosen one marked. Same links as the phone's
	// chips and Filters sheet (SearchPage builds them), so a filter is always a plain address.
	import Icon from '../Icon.svelte';
	import type { IconName } from '../ui/action.js';

	type Option = { value: string; text: string; n: number; href: string; icon?: string };
	type Row = { key: string; label: string; all: string; chosen: string; options: Option[] };
	let { rows, clear }: { rows: Row[]; clear?: string } = $props();
</script>

<nav class="rail" aria-label="Filter the results">
	{#each rows as r (r.key)}
		<section class="f" aria-labelledby="f-{r.key}">
			<h2 id="f-{r.key}" class="f-h">{r.label}</h2>
			<ul>
				<li>
					<a
						class="opt"
						href={r.all}
						data-sveltekit-replacestate
						data-sveltekit-noscroll
						aria-current={!r.chosen ? 'true' : undefined}
					>
						All
					</a>
				</li>
				{#each r.options as o (o.value)}
					<li>
						<a
							class="opt"
							href={o.href}
							data-sveltekit-replacestate
							data-sveltekit-noscroll
							aria-current={r.chosen === o.value ? 'true' : undefined}
						>
							{#if o.icon}<span class="ic"><Icon name={o.icon as IconName} size={16} /></span>{/if}
							<span class="t">{o.text}</span>
							<span class="n">{o.n}</span>
						</a>
					</li>
				{/each}
			</ul>
		</section>
	{/each}
	{#if clear}
		<a class="clear" href={clear} data-sveltekit-replacestate data-sveltekit-noscroll>
			Clear filters
		</a>
	{/if}
</nav>

<style>
	.rail {
		display: flex;
		flex-direction: column;
		gap: var(--s-5);
		position: sticky;
		top: calc(var(--rail-top, 0px) + var(--s-4));
		max-height: calc(100dvh - var(--rail-top, 0px) - var(--s-8));
		overflow-y: auto;
		overscroll-behavior: contain;
		scrollbar-width: thin;
		padding-right: var(--s-2);
	}
	.f-h {
		margin: 0 0 var(--s-1);
		padding: 0 var(--s-2);
		font-size: var(--t-xs);
		font-weight: var(--w-bold);
		color: var(--ink2);
	}
	ul {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.opt {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		min-height: var(--tap);
		padding: 0 var(--s-2);
		border-radius: var(--r-sm);
		color: var(--ink);
		font-size: var(--t-sm);
		text-decoration: none;
		transition: background-color var(--dur-1) var(--press);
	}
	@media (hover: hover) {
		.opt:hover {
			background: var(--sf2);
		}
	}
	.opt[aria-current='true'] {
		background: var(--accbg);
		color: var(--acc);
		font-weight: var(--w-semi);
	}
	.opt:focus-visible,
	.clear:focus-visible {
		outline: 3px solid var(--sky);
		outline-offset: -3px;
	}
	.ic {
		display: inline-flex;
		color: var(--ink3);
	}
	[aria-current='true'] .ic {
		color: inherit;
	}
	.t {
		flex: 1;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.n {
		font-size: var(--t-xs);
		color: var(--ink2);
		font-variant-numeric: tabular-nums;
	}
	.clear {
		align-self: flex-start;
		display: inline-flex;
		align-items: center;
		min-height: var(--tap);
		padding: 0 var(--s-2);
		color: var(--acc);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
	}
	@media (prefers-reduced-motion: reduce) {
		.opt {
			transition: none;
		}
	}
</style>
