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
	import DocText from './DocText.svelte';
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
				<DocText text={d.text} />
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
