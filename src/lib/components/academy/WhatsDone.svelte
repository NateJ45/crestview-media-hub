<script lang="ts">
	// "What you have done" on Progress (docs/REFERENCE.md "Reading progress", DESIGN.md "Reading
	// progress"): per kind of content, how much the reader has done and how much is left, each
	// with the number and a word beside the bar, then up to three things to read next. Own
	// numbers only; nothing is red, nothing expires, nothing compares people.
	import { ProgressBar } from '#lib/components/ui/index.js';
	import Icon from '#lib/components/Icon.svelte';
	import type { KindTotal } from '#lib/reading.js';

	let {
		rows,
		next
	}: {
		rows: readonly KindTotal[];
		next: readonly { title: string; href: string; word: string }[];
	} = $props();
</script>

<div class="wd">
	<ul class="rows">
		{#each rows as r (r.id)}
			<li>
				<ProgressBar
					value={r.done}
					max={r.total}
					label={r.label}
					count="{r.done} of {r.total}, {r.percent}%"
					zero="None yet, {r.total} to go"
				/>
			</li>
		{/each}
	</ul>
	{#if next.length}
		<div class="next">
			<h3 class="next-h">Next to read</h3>
			<ul class="next-list">
				{#each next as n (n.href)}
					<li>
						<a href={n.href}>
							<Icon name="book" size={18} />
							<span class="t">{n.title}</span>
							<span class="w">{n.word}</span>
						</a>
					</li>
				{/each}
			</ul>
		</div>
	{/if}
</div>

<style>
	.wd {
		display: grid;
		gap: var(--s-5);
		grid-template-columns: minmax(0, 3fr) minmax(0, 2fr);
		align-items: start;
	}
	.rows,
	.next-list {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		/* One shrinkable column: a long title ellipses instead of pushing its word off a phone. */
		grid-template-columns: minmax(0, 1fr);
		gap: var(--s-4);
	}
	.next-list {
		gap: var(--s-1);
	}
	.next-h {
		margin: 0 0 var(--s-2);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		color: var(--ink2);
	}
	.next-list a {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		min-height: 44px;
		padding-inline: var(--s-2);
		border-radius: var(--r-sm);
		color: var(--ink);
		text-decoration: none;
		transition: background var(--dur-2) var(--ease-out);
	}
	.next-list a:hover,
	.next-list a:focus-visible {
		background: var(--sf2);
	}
	.t {
		flex: 1;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.w {
		font-size: var(--t-sm);
		color: var(--ink2);
		white-space: nowrap;
	}
	@media (max-width: 719.98px) {
		.wd {
			grid-template-columns: minmax(0, 1fr);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.next-list a {
			transition: none;
		}
	}
</style>
