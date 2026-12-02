<script lang="ts">
	// This Sunday's worship documents as the planner wrote them (docs/DESIGN.md "The planner's
	// document"): one card per file, its full words in reading order, drawn as text. A line whose
	// pieces sat a wide gap apart keeps them apart on three fixed columns (what it is, what is
	// sung or said, who leads it: the last piece always sits at the right), a Word table keeps
	// its columns, and a line in capitals is a little heavier. Nothing is reworded, reordered or
	// left out. A file with no words to read (a scan, an old Word file) shows the file itself: a
	// PDF in a frame, anything else as a download.
	import { Card } from '#lib/components/ui/index.js';
	import { kindName, receivedLabel } from '#lib/worship.js';
	import { docParts } from '#lib/worship-text.js';
	import type { PageDoc } from '#lib/server/worship-docs.js';
	import type { ServiceName } from '#lib/team.js';

	let { docs, service }: { docs: PageDoc[]; service: ServiceName } = $props();

	const fileHref = (d: PageDoc) => `/worship/${d.id}${d.ext === 'pdf' ? '' : '?download'}`;
	const fileWord = (d: PageDoc) => (d.ext === 'pdf' ? 'Open the PDF' : 'Download the Word file');
	const figure = (d: PageDoc) =>
		`${d.service !== service ? `${d.service}, received` : 'Received'} ${receivedLabel(d.receivedAt)}`;
</script>

<div class="wdocs">
	{#each docs as d (d.id)}
		<!-- When it came goes in the foot, not the header: on a phone in Large text the header has
		     room for the title only. -->
		<Card title={kindName(d.kind)} sem="worship-docs">
			{#if d.text}
				<div class="wd-text">
					{#each docParts(d.text) as p, i (i)}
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
			{:else if d.ext === 'pdf'}
				<p class="wd-note">The words could not be read out of this file, so here is the file.</p>
				<object class="wd-embed" data="/worship/{d.id}" type="application/pdf" title={d.fileName}>
					<p class="wd-note">This browser does not show PDFs in the page.</p>
				</object>
			{:else}
				<p class="wd-note">The words could not be read out of this file.</p>
			{/if}
			<p class="wd-file">
				<span class="wd-name">{d.fileName}<br />{figure(d)}</span>
				<a href={fileHref(d)} target={d.ext === 'pdf' ? '_blank' : undefined} rel="noopener">
					{fileWord(d)}
				</a>
			</p>
		</Card>
	{/each}
</div>

<style>
	.wdocs {
		display: grid;
		gap: var(--gutter);
		/* Two documents side by side when there is room: the width is used, the page stays short. */
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 30rem), 1fr));
		align-items: start;
		min-width: 0;
	}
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
	.wd-note {
		margin: 0 0 var(--s-3);
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.wd-embed {
		display: block;
		width: 100%;
		height: min(80vh, 60rem);
		border: 1px solid var(--ln);
		border-radius: var(--r-md);
		background: var(--sf2);
	}
	.wd-file {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		align-items: end;
		gap: var(--s-1) var(--s-4);
		margin: var(--s-4) 0 0;
		padding-top: var(--s-3);
		border-top: 1px solid var(--ln);
		color: var(--ink3);
		font-size: var(--t-sm);
		overflow-wrap: anywhere;
	}
</style>
