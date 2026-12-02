<script lang="ts">
	// The planner's words drawn as text (docs/DESIGN.md "The planner's document"): the stored
	// text of a worship document, or the part of it under one item. A line whose pieces sat a
	// wide gap apart keeps them apart on three fixed columns (what it is, what is sung or said,
	// who leads it: the last piece always sits at the right), a Word table keeps its columns, and
	// a line in capitals is a little heavier. Nothing is reworded, reordered or left out, and it
	// is never drawn as markup.
	import { docParts } from '#lib/worship-text.js';

	let { text }: { text: string } = $props();
</script>

<div class="wd-text">
	{#each docParts(text) as p, i (i)}
		{#if p.type === 'gap'}
			<div class="wd-gap" aria-hidden="true"></div>
		{:else if p.type === 'table'}
			<div class="wd-table" style:--cols={p.cols}>
				{#each p.rows as row, r (r)}
					<!-- The first row names the columns, as in the blocking chart. On a phone the
					     cells go under each other, each with its column's name. -->
					<p class="wd-tr" class:wd-head={r === 0} class:wd-names={r === 0}>
						{#each row as cell, k (k)}
							<span class:empty={!cell}>
								{#if r > 0 && k > 0 && p.rows[0][k]}
									<span class="wd-lbl">{p.rows[0][k]}: </span>
								{/if}{cell}
							</span>
						{/each}
					</p>
				{/each}
			</div>
		{:else if p.parts.length === 1}
			<p class:wd-head={p.heading}>{p.parts[0]}</p>
		{:else}
			<p class="wd-row" class:wd-head={p.heading}>
				<span class="a">{p.parts[0]}</span>
				{#if p.parts.length > 2}
					<span class="b">{p.parts.slice(1, -1).join(' · ')}</span>
				{/if}
				<span class="c">{p.parts[p.parts.length - 1]}</span>
			</p>
		{/if}
	{/each}
</div>

<style>
	.wd-text {
		container-type: inline-size;
		display: grid;
		gap: var(--s-1);
		min-width: 0;
	}
	.wd-text p {
		margin: 0;
		color: var(--ink);
		line-height: 1.5;
		overflow-wrap: anywhere;
	}
	.wd-head {
		font-weight: 650;
	}
	/* A line with pieces: three fixed columns, so every line's pieces start at the same place. */
	.wd-row {
		display: grid;
		grid-template-columns: minmax(0, 5fr) minmax(0, 4fr) minmax(0, 3fr);
		column-gap: var(--s-4);
	}
	.wd-row .a:nth-last-child(2) {
		grid-column: 1 / span 2;
	}
	.wd-row .b,
	.wd-row .c {
		color: var(--ink2);
		font-weight: 400;
	}
	.wd-row .c {
		grid-column: 3;
		text-align: right;
	}
	.wd-table {
		display: grid;
		gap: var(--s-1);
		padding-block: var(--s-2);
	}
	.wd-tr {
		display: grid;
		grid-template-columns: repeat(var(--cols), minmax(0, 1fr));
		column-gap: var(--s-4);
		padding-block: var(--s-1);
		border-top: 1px solid var(--ln);
	}
	.wd-tr > span + span {
		color: var(--ink2);
		font-weight: inherit;
	}
	.wd-lbl {
		display: none;
		color: var(--ink3);
		text-transform: lowercase;
	}
	.wd-gap {
		height: var(--s-3);
	}
	/* A phone: the pieces of a line go under each other, the first leading, none dropped. */
	@container (max-width: 22rem) {
		.wd-row {
			display: flex;
			flex-wrap: wrap;
			column-gap: var(--s-4);
		}
		.wd-row .a {
			flex: 1 0 100%;
		}
		.wd-row .c {
			text-align: left;
		}
	}
	@container (max-width: 34rem) {
		.wd-tr {
			display: flex;
			flex-direction: column;
		}
		.wd-tr > span:first-child {
			font-weight: 650;
		}
		.wd-tr .empty,
		.wd-names {
			display: none;
		}
		.wd-lbl {
			display: inline;
		}
	}
</style>
