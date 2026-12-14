<script lang="ts">
	// This Sunday's worship documents as the planner wrote them (docs/DESIGN.md "The planner's
	// document"): one card per file, its full words in reading order, drawn by DocText as a page to
	// read (title block, sections with the item kind, stanzas, speakers, tables). With room, the
	// order of worship is on the left and the other files stack on the right. Nothing is reworded,
	// reordered or left out. A file with no words to read (a scan, an old Word file) shows the
	// file itself: a PDF in a frame, anything else as a download.
	import { serviceName } from '#lib/catalog.js';
	import { Card } from '#lib/components/ui/index.js';
	import { kindName, receivedLabel } from '#lib/worship.js';
	import DocText from './DocText.svelte';
	import type { PageDoc } from '#lib/server/worship-docs.js';
	import type { ServiceName } from '#lib/team.js';

	let { docs, service }: { docs: PageDoc[]; service: ServiceName } = $props();

	const fileHref = (d: PageDoc) => `/worship-team/${d.id}${d.ext === 'pdf' ? '' : '?download'}`;
	const fileWord = (d: PageDoc) => (d.ext === 'pdf' ? 'Open the PDF' : 'Download the Word file');
	/** The order of worship leads; the rest (a liturgy, the blocking chart) sit beside it. */
	const lead = $derived(docs.find((d) => d.kind === 'order') ?? docs[0]);
	const side = $derived(
		docs
			.filter((d) => d !== lead)
			.sort((a, b) => Number(a.kind === 'blocking') - Number(b.kind === 'blocking'))
	);
	const figure = (d: PageDoc) =>
		`${d.service !== service ? `${serviceName(d.service)}, received` : 'Received'} ${receivedLabel(d.receivedAt)}`;
</script>

{#snippet doc(d: PageDoc)}
	<!-- When it came goes in the foot, not the header: on a phone in Large text the header has
	     room for the title only. -->
	<Card title={kindName(d.kind)} sem="worship-docs">
		{#if d.text}
			<DocText text={d.text} lead label={kindName(d.kind)} />
		{:else if d.ext === 'pdf'}
			<p class="wd-note">The words could not be read out of this file, so here is the file.</p>
			<object
				class="wd-embed"
				data="/worship-team/{d.id}"
				type="application/pdf"
				title={d.fileName}
			>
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
{/snippet}

<div class="wdocs">
	<div class="wd-cols" class:solo={!side.length}>
		{#if lead}<div class="wd-lead">{@render doc(lead)}</div>{/if}
		{#if side.length}
			<div class="wd-side">
				{#each side as d (d.id)}{@render doc(d)}{/each}
			</div>
		{/if}
	</div>
</div>

<style>
	.wdocs {
		container-type: inline-size;
		min-width: 0;
	}
	/* One column on a phone and a narrow window. With room, the order of worship on the left (it
	   is the long one) and the other documents stacked on the right, so the width is used and
	   the page stays short. One document alone keeps a reading measure. */
	.wd-cols,
	.wd-side {
		display: grid;
		gap: var(--gutter);
		align-items: start;
		min-width: 0;
	}
	.wd-cols.solo {
		max-width: 56rem;
	}
	@container (min-width: 60rem) {
		.wd-cols:not(.solo) {
			grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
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
		border-radius: var(--r-sm);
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
