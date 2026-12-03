<script lang="ts">
	// The planner's words drawn as a page to read (docs/DESIGN.md "The planner's document"): the
	// stored text of a worship document, or the part of it under one item. `docShape` gives it a
	// title block (with `lead`), sections that start at each line in capitals (the item kind's
	// icon and colour, what is sung or said, who leads it), stanzas with the speaker drawn apart,
	// page breaks and tables (DocTable). Nothing is reworded, reordered or left out, and it is
	// never drawn as markup.
	import Icon from '#lib/components/Icon.svelte';
	import { KIND_ICON } from '#lib/cue-grid.js';
	import { docShape } from '#lib/doc-blocks.js';
	import DocTable from './DocTable.svelte';

	let {
		text,
		lead = false,
		label = 'Table'
	}: {
		text: string;
		/** The whole document: draw its opening lines as the title block. */
		lead?: boolean;
		/** Names a table inside the words for screen readers. */
		label?: string;
	} = $props();

	const shape = $derived(docShape(text, { lead }));
</script>

<div class="dt" class:lead>
	{#if shape.masthead.length}
		<header class="mast">
			{#each shape.masthead as line, i (i)}
				<p class={i === 0 ? 'eyebrow' : i === 1 ? 'title' : 'sub'}>{line}</p>
			{/each}
		</header>
	{/if}

	{#each shape.sections as s, si (si)}
		<section class="sec" class:headed={!!s.heading}>
			{#if s.heading}
				{@const h = s.heading}
				<div class="h" style:--k="var(--k-{h.kind})">
					<span class="kind" aria-hidden="true">
						<Icon name={KIND_ICON[h.kind]} size={15} stroke={2.4} />
					</span>
					<p class="ht">
						<span class="hname">{h.text}</span>
						{#if h.title}<span class="htitle">{h.title}</span>{/if}
					</p>
					{#if h.who}<p class="who">{h.who}</p>{/if}
				</div>
			{/if}
			{#if s.blocks.length}
				<div class="body">
					{#each s.blocks as b, bi (bi)}
						{#if b.type === 'stanza'}
							<p class="stanza">
								{#each b.lines as l, li (li)}
									<span class="line">
										{#if l.speaker}<b class="sp">{l.speaker}:</b>{' '}{/if}{l.text}
									</span>
								{/each}
							</p>
						{:else if b.type === 'row'}
							<p class="row">
								<span class="a">{b.parts[0]}</span>
								{#if b.parts.length > 2}
									<span class="b">{b.parts.slice(1, -1).join(' · ')}</span>
								{/if}
								<span class="c">{b.parts[b.parts.length - 1]}</span>
							</p>
						{:else if b.type === 'table'}
							<DocTable head={b.head} rows={b.rows} kinds={b.kinds} {label} />
						{:else}
							<p class="page" aria-label="End of page {b.n}"><span>{b.n}</span></p>
						{/if}
					{/each}
				</div>
			{/if}
		</section>
	{/each}
</div>

<style>
	.dt {
		container-type: inline-size;
		display: grid;
		min-width: 0;
		color: var(--ink);
		/* 1.5: the Words fold clamps by this line height. */
		line-height: var(--lh-body);
	}
	.dt p {
		margin: 0;
		overflow-wrap: break-word;
	}

	/* The title block: date, service, sermon and preacher as the document opens. */
	.mast {
		display: grid;
		gap: var(--s-1);
		margin-bottom: var(--s-4);
		padding: var(--s-4) var(--s-5);
		border-radius: var(--r-sm);
		background: var(--sf2);
		border-left: 3px solid var(--acc);
	}
	.mast .eyebrow {
		font-size: var(--t-xs);
		font-weight: var(--w-bold);
		letter-spacing: var(--track-caps);
		text-transform: uppercase;
		color: var(--ink3);
	}
	.mast .title {
		font-size: var(--t-lg);
		font-weight: var(--w-bold);
		line-height: var(--lh-snug);
		text-wrap: balance;
	}
	.mast .sub {
		color: var(--ink2);
	}

	/* A section starts at each line in capitals; a hairline above it, its body set in under the
	   icon so the headings make a column you can scan. */
	.sec {
		display: grid;
		gap: var(--s-2);
	}
	.sec + .sec {
		margin-top: var(--s-3);
		padding-top: var(--s-3);
		border-top: 1px solid var(--ln);
	}
	.h {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr) auto;
		align-items: start;
		column-gap: var(--s-3);
	}
	.kind {
		display: inline-grid;
		place-items: center;
		width: 1.75rem;
		height: 1.75rem;
		border-radius: var(--r-sm);
		color: var(--k);
		background: color-mix(in srgb, var(--k) 14%, transparent);
	}
	.ht {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		column-gap: var(--s-3);
		padding-top: var(--s-1);
	}
	.hname {
		font-size: var(--t-sm);
		font-weight: var(--w-bold);
		letter-spacing: var(--track-caps);
	}
	.htitle {
		font-weight: var(--w-semi);
		color: var(--ink);
	}
	.who {
		padding-top: var(--s-1);
		font-size: var(--t-sm);
		color: var(--ink2);
		text-align: right;
	}
	.headed .body {
		padding-left: calc(1.75rem + var(--s-3)) /* raw-ok: lines up under the 1.75rem heading mark */;
	}
	.body {
		display: grid;
		gap: var(--s-3);
		min-width: 0;
	}

	/* A stanza: its lines kept as lines, a gap between stanzas. */
	.stanza {
		display: grid;
	}
	/* A line that wraps hangs in under its first word, so each line of a verse or a reading
	   still starts at the margin. */
	.line {
		display: block;
		padding-left: 1em;
		text-indent: -1em;
	}
	.sp {
		font-weight: var(--w-bold);
		color: var(--ink);
	}

	/* A line whose pieces sat a wide gap apart: three fixed columns, the last at the right. */
	.row {
		display: grid;
		grid-template-columns: minmax(0, 5fr) minmax(0, 4fr) minmax(0, 3fr);
		column-gap: var(--s-4);
	}
	.row .a:nth-last-child(2) {
		grid-column: 1 / span 2;
	}
	.row .b,
	.row .c {
		color: var(--ink2);
	}
	.row .c {
		grid-column: 3;
		text-align: right;
	}

	/* A page number where the page ended: a quiet break, the number in the middle. */
	.page {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		font-size: var(--t-xs);
		color: var(--ink3);
		font-variant-numeric: tabular-nums;
	}
	.page::before,
	.page::after {
		content: '';
		flex: 1;
		border-top: 1px dashed var(--ln);
	}

	/* Narrow (a phone, the Words fold): who leads goes under the heading, the body is not set in,
	   and the pieces of a line stack. */
	@container (max-width: 26rem) {
		.h {
			grid-template-columns: auto minmax(0, 1fr);
		}
		.who {
			grid-column: 2;
			padding-top: 0;
			text-align: left;
		}
		.headed .body {
			padding-left: 0;
		}
		.row {
			display: flex;
			flex-wrap: wrap;
			column-gap: var(--s-4);
		}
		.row .a {
			flex: 1 0 100%;
		}
		.row .c {
			text-align: left;
		}
	}
</style>
