<script lang="ts">
	// One document: what it is and where it fits, the file itself, and its text. A document
	// that is not current says so before anything else. DESIGN.md "Document library".
	// Order (wave 2.8): the file first, then about, text, links, which is the phone order; from
	// 1280px the grid places them as before (the file beside the rest). Under 1024px the one
	// thing to do, "Open the file" (or Download, or the official link), is docked by the thumb.
	import Icon from '#lib/components/Icon.svelte';
	import DocViewer from './DocViewer.svelte';
	import FlagForm from './FlagForm.svelte';
	import LibraryStatus from './LibraryStatus.svelte';
	import { ActionBar, Button, Card, ListRow, PageHeader } from '#lib/components/ui/index.js';
	import type { Action } from '#lib/components/ui/action.js';
	import { GEAR_JOB_WORDS } from '#lib/gear.js';
	import {
		datedWords,
		isImage,
		isPdf,
		libraryFileHref,
		libraryHref,
		LIBRARY_KIND_WORDS,
		LIBRARY_VISIBILITY_WORDS,
		type LibraryItem
	} from '#lib/library.js';

	let {
		data
	}: {
		data: {
			doc: LibraryItem;
			/** ISO time: the later of its last edit and the last coordinator check. */
			checkedAt?: string;
			flagged?: boolean;
			canManage: boolean;
			page: number | null;
			replacedBy: { id: string; title: string } | null;
			replaces: { id: string; title: string }[];
			gear: { id: string; name: string }[];
			guides: { slug: string; title: string }[];
		};
	} = $props();

	const doc = $derived(data.doc);
	const old = $derived(doc.status !== 'current');
	const facts = $derived(
		[
			['Kind', LIBRARY_KIND_WORDS[doc.kind]],
			['Room', doc.room || 'Not tied to a room'],
			['Date', datedWords(doc.dated)],
			['For', doc.jobs.map((j) => GEAR_JOB_WORDS[j]).join(', ')],
			['From', doc.source],
			['Model', doc.model],
			['Who can see it', data.canManage ? LIBRARY_VISIBILITY_WORDS[doc.visibility] : '']
		].filter(([, v]) => v)
	);
	const pageTexts = $derived(doc.body ? doc.body.split('\f') : []);
	const linkWord = $derived(doc.kind === 'manual' ? 'Official manual' : 'Open the link');
	// The docked action on a phone: the file when we hold one, else the link.
	const primary = $derived<Action | undefined>(
		doc.file
			? isPdf(doc.file.type) || doc.file.type === 'text/plain' || isImage(doc.file.type)
				? { label: 'Open the file', href: libraryFileHref(doc.id, data.page) }
				: { label: 'Download', href: `${libraryFileHref(doc.id)}?download` }
			: doc.link
				? { label: linkWord, href: doc.link }
				: undefined
	);
	const hasLinks = $derived(
		data.gear.length > 0 || data.guides.length > 0 || data.replaces.length > 0
	);
</script>

<PageHeader
	title={doc.title}
	back={{ href: '/wiki/library', label: 'All documents' }}
	sem="lib-{doc.kind}"
>
	{#snippet actions()}
		{#if doc.link}
			<!-- With no file the docked bar carries this link under 1024px: not twice. -->
			<span class={doc.file ? 'act' : 'act wide'}>
				<Button href={doc.link}>{linkWord}</Button>
			</span>
		{/if}
		{#if data.canManage}
			<Button href="/admin/wiki/library/{doc.id}" variant="secondary" icon="edit">Edit</Button>
		{/if}
	{/snippet}
</PageHeader>

{#if old || doc.archivedAt}
	<div class="warn" role="note">
		<Icon name="alert" size={22} />
		<div>
			<strong>
				{doc.archivedAt
					? 'Archived. Only leaders can open this.'
					: doc.status === 'superseded'
						? 'Superseded. These are not today’s instructions.'
						: 'Historical record. These are not today’s instructions.'}
			</strong>
			{#if data.replacedBy}
				<p>Use <a href={libraryHref(data.replacedBy.id)}>{data.replacedBy.title}</a> instead.</p>
			{/if}
		</div>
	</div>
{/if}

<div class="item" class:filed={!!doc.file}>
	{#if doc.file}
		<Card class="a-file" title={doc.kind === 'manual' ? 'Our copy' : 'The document'} pad="flush">
			<div id="our-copy">
				<DocViewer id={doc.id} file={doc.file} title={doc.title} page={data.page} docked />
			</div>
		</Card>
	{/if}

	<Card class="a-about" title="About this document">
		{#snippet action()}<LibraryStatus status={doc.status} />{/snippet}
		<p class="sum">{doc.summary || 'No summary yet.'}</p>
		<dl>
			{#each facts as [k, v] (k)}
				<div>
					<dt>{k}</dt>
					<dd>{v}</dd>
				</div>
			{/each}
		</dl>
		<FlagForm checkedAt={data.checkedAt} flagged={data.flagged} />
		{#if doc.kind === 'manual'}
			<dl class="copies">
				<div>
					<dt>Official link</dt>
					<dd>
						{#if doc.link}
							<a href={doc.link} target="_blank" rel="noopener noreferrer">
								{new URL(doc.link).hostname}
							</a>
						{:else}Not added yet{/if}
					</dd>
				</div>
				<div>
					<dt>Our copy</dt>
					<dd>
						{#if doc.file}
							<a href="#our-copy">{doc.file.name}</a>
						{:else}None stored. If the link stops working, a leader can add one.{/if}
					</dd>
				</div>
			</dl>
		{/if}
	</Card>

	<Card class="a-text" title="Text of this document" pad="md">
		{#if pageTexts.length}
			<details open={!doc.file}>
				<summary>
					{doc.bodyFrom === 'typed' ? 'Typed in from the original' : 'Read from the file'}
				</summary>
				<!-- Plain text, never markup. -->
				<div class="text">
					{#each pageTexts as t, i (i)}
						{#if pageTexts.length > 1}<h3>Page {i + 1}</h3>{/if}
						<p>{t}</p>
					{/each}
				</div>
			</details>
		{:else}
			<p class="none">
				<strong>Not searchable inside yet.</strong>
				{doc.file
					? 'This is a scan, a photo or a drawing. A leader can type what it says.'
					: 'Nothing has been typed in for it.'}
			</p>
		{/if}
	</Card>

	<Card class="a-links" title="Linked to" pad={hasLinks ? 'flush' : 'line'}>
		{#if hasLinks}
			<ul class="ui-list">
				{#each data.gear as g (g.id)}
					<ListRow title={g.name} meta="Gear" href="/my/gear/{g.id}" sem="gear" />
				{/each}
				{#each data.guides as g (g.slug)}
					<ListRow title={g.title} meta="Guide" href="/wiki/{g.slug}" sem="guides" />
				{/each}
				{#each data.replaces as d (d.id)}
					<ListRow
						title={d.title}
						meta="Older, replaced by this one"
						href={libraryHref(d.id)}
						sem="record-of-changes"
					/>
				{/each}
			</ul>
		{:else}
			Not linked to any gear or guide yet.
		{/if}
	</Card>
</div>

{#if primary}
	<ActionBar {primary} desktop="hide" label="This document" />
{/if}

<style>
	/* Phones and tablets: the file, about, its text, links. From 1280px the file stands beside
	   the rest, so it is on screen without scrolling, and about, links, text keep their order. */
	.act {
		display: contents;
	}
	@media (max-width: 1023.98px) {
		.act.wide {
			display: none;
		}
	}
	.item {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--gutter);
	}
	@media (min-width: 1280px) {
		.item.filed {
			grid-template-columns: minmax(0, 2fr) minmax(0, 3fr);
			grid-template-rows: auto auto 1fr;
			align-items: start;
		}
		.item.filed > :global(.a-file) {
			grid-column: 2;
			grid-row: 1 / span 3;
		}
		.item.filed > :global(.a-about),
		.item.filed > :global(.a-links),
		.item.filed > :global(.a-text) {
			grid-column: 1;
		}
		.item > :global(.a-about) {
			grid-row: 1;
		}
		.item.filed > :global(.a-links) {
			grid-row: 2;
		}
		.item.filed > :global(.a-text) {
			grid-row: 3;
		}
		/* No file (2026-12-05 polish): the words are the document, so they take the wide column
		   at the reading size, with about and links beside them instead of above. */
		.item:not(.filed) {
			grid-template-columns: minmax(0, 3fr) minmax(0, 2fr);
			grid-template-rows: auto 1fr;
			align-items: start;
		}
		.item:not(.filed) > :global(.a-text) {
			grid-column: 1;
			grid-row: 1 / span 2;
		}
		.item:not(.filed) > :global(.a-about) {
			grid-column: 2;
			grid-row: 1;
		}
		.item:not(.filed) > :global(.a-links) {
			grid-column: 2;
			grid-row: 2;
		}
	}
	.warn {
		display: flex;
		gap: var(--s-3);
		margin-bottom: var(--gutter);
		padding: var(--s-3) var(--s-4);
		border-radius: var(--r-sm);
		background: var(--warnbg);
		box-shadow: var(--ring-warn);
	}
	.warn :global(svg) {
		flex: none;
		color: var(--warn);
	}
	.warn p {
		margin: var(--s-1) 0 0;
	}
	.sum,
	.none {
		margin: 0;
		max-width: 75ch;
		overflow-wrap: anywhere;
	}
	.sum {
		white-space: pre-line;
	}
	dl {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 12rem), 1fr));
		gap: var(--s-3) var(--s-4);
		margin: var(--s-4) 0 0;
	}
	dl div {
		min-width: 0;
	}
	dt {
		font-size: var(--t-xs);
		font-weight: var(--w-bold);
		color: var(--ink2);
	}
	dd {
		margin: 0;
		overflow-wrap: anywhere;
	}
	.copies {
		padding-top: var(--s-3);
		border-top: 1px solid var(--ln);
	}
	summary {
		display: flex;
		align-items: center;
		min-height: var(--btn-h);
		cursor: pointer;
		font-weight: var(--w-bold);
		color: var(--acc);
	}
	.text {
		max-width: var(--measure-read);
		font-size: var(--t-read);
	}
	.text h3 {
		margin: var(--s-4) 0 var(--s-2);
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	.text p {
		margin: 0;
		white-space: pre-wrap;
		overflow-wrap: anywhere;
		line-height: var(--lh-read);
	}
</style>
