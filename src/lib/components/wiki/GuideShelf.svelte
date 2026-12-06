<script lang="ts">
	// The guides home's side column below "Something's wrong?" (2026-12-05 polish): the guides
	// this reader started and has not finished ("Pick up where you left off", their own reading
	// only, a thin bar and the percent in words, never a nag), then "Recently updated" as tight
	// rows with the date at the right. Both are short: three started guides at most, five
	// changes (three on a phone).
	import { Card } from '#lib/components/ui/index.js';
	import { relativeDate } from '#lib/wiki/reader.js';
	import type { WikiPageSummary } from '#lib/wiki/types.js';

	let {
		going,
		recent
	}: {
		going: { page: WikiPageSummary; percent: number }[];
		recent: WikiPageSummary[];
	} = $props();
</script>

{#if going.length}
	<Card title="Pick up where you left off" sem="guides" pad="flush">
		<ul class="list">
			{#each going as g (g.page.id)}
				<li>
					<a class="row" href="/wiki/{g.page.slug}">
						<span class="t">{g.page.title}</span>
						<span class="bar" aria-hidden="true"><span style:width="{g.percent}%"></span></span>
						<span class="m">{g.percent}% read</span>
					</a>
				</li>
			{/each}
		</ul>
	</Card>
{/if}

{#if recent.length}
	<Card tour="guides-recent" title="Recently updated" sem="changes" pad="flush">
		<ul class="list recent">
			{#each recent as p (p.id)}
				<li>
					<a class="row line" href="/wiki/{p.slug}">
						<span class="t">{p.title}</span>
						<span class="m when">{relativeDate(p.updatedAt)}</span>
					</a>
				</li>
			{/each}
		</ul>
	</Card>
{/if}

<style>
	.list {
		list-style: none;
		margin: 0;
		padding: 0 var(--s-2) var(--s-2);
	}
	.row {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		align-items: center;
		gap: var(--s-1) var(--s-3);
		min-height: var(--tap);
		padding: var(--s-2);
		border-radius: var(--r-sm);
		color: var(--ink);
		text-decoration: none;
		transition: background-color var(--dur-1) var(--press);
	}
	@media (hover: hover) {
		.row:hover {
			background: var(--sf2);
		}
		.row:hover .t {
			color: var(--acc);
		}
	}
	.row:focus-visible {
		outline: 3px solid var(--sky);
		outline-offset: 2px;
	}
	.t {
		min-width: 0;
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		line-height: var(--lh-snug);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.bar {
		grid-column: 1;
		grid-row: 2;
		height: var(--s-1);
		border-radius: var(--r-pill);
		background: var(--ln);
		overflow: hidden;
	}
	.bar > span {
		display: block;
		height: 100%;
		border-radius: inherit;
		background: var(--acc);
	}
	.m {
		font-size: var(--t-xs);
		color: var(--ink2);
		white-space: nowrap;
	}
	.row:not(.line) .m {
		grid-row: 2;
	}
	/* Three changes on a phone, five from 1024px. */
	@media (max-width: 1023.98px) {
		.recent > li:nth-child(n + 4) {
			display: none;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.row {
			transition: none;
		}
	}
</style>
