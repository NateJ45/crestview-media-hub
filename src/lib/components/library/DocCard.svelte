<script lang="ts">
	// One document in the grid: a whole-card link. Icon by kind, title, room and date, the
	// status lamp with its word, what it is linked to, and the matching words when searching.
	// `row`: under 640px it is a compact search-result row instead (kind tile, title, the marked
	// words on one or two lines, the status word only when it is not current).
	import Icon from '../Icon.svelte';
	import { IconTile } from '#lib/components/ui/index.js';
	import {
		datedWords,
		libraryHref,
		LIBRARY_KIND_WORDS,
		type LibraryCard,
		type Piece
	} from '#lib/library.js';
	import LibraryStatus from './LibraryStatus.svelte';
	import Snippet from './Snippet.svelte';

	let {
		doc,
		linked = [],
		snippet,
		page = null,
		row = false
	}: {
		doc: LibraryCard;
		/** Names of the gear it is about. */
		linked?: string[];
		snippet?: Piece[];
		/** The PDF page the search words are on. */
		page?: number | null;
		/** A compact row on a phone (search results). */
		row?: boolean;
	} = $props();
</script>

<a class="doc {doc.status}" class:row href={libraryHref(doc.id, page)}>
	<span class="top">
		<IconTile sem="lib-{doc.kind}" size="lg" />
		<span class="head">
			<span class="title">{doc.title}</span>
			<span class="meta">{LIBRARY_KIND_WORDS[doc.kind]}</span>
		</span>
	</span>
	<span class="meta where">
		{doc.room || 'Not tied to a room'} · {datedWords(doc.dated)}{page ? ` · page ${page}` : ''}
	</span>
	{#if snippet?.length}
		<span class="found"><Snippet pieces={snippet} /></span>
	{:else if doc.summary}
		<span class="sum">{doc.summary}</span>
	{/if}
	<span class="foot">
		<span class="lamps">
			<LibraryStatus status={doc.status} />
			{#if doc.visibility === 'coordinators'}
				<span class="tag"><Icon name="user" size={14} /> Leaders only</span>
			{/if}
			{#if !doc.hasText && doc.file}
				<span class="tag"><Icon name="search" size={14} /> Not searchable inside yet</span>
			{/if}
		</span>
		{#if linked.length}<span class="meta linked where">Linked to: {linked.join(', ')}</span>{/if}
	</span>
</a>

<style>
	.doc {
		display: flex;
		flex-direction: column;
		gap: var(--s-3);
		min-width: 0;
		height: 100%;
		padding: var(--card-pad);
		border-radius: var(--r-lg);
		background: var(--sf);
		box-shadow: var(--e-1);
		color: var(--ink);
		text-decoration: none;
		transition:
			box-shadow var(--dur-2) var(--ease-out),
			transform var(--dur-2) var(--ease-out);
	}
	/* An old document must never look like today's instructions. */
	.superseded,
	.historical {
		background: var(--sf2);
		box-shadow: var(--ring-firm);
	}
	@media (hover: hover) {
		.doc:hover {
			transform: translateY(-2px);
			box-shadow: var(--ring-acc);
		}
	}
	.doc:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 2px;
	}
	@media (prefers-reduced-motion: reduce) {
		.doc:hover {
			transform: none;
		}
	}
	.top {
		display: flex;
		align-items: flex-start;
		gap: var(--s-3);
		min-width: 0;
	}
	.head {
		display: flex;
		flex-direction: column;
		min-width: 0;
	}
	.title {
		font-weight: var(--w-bold);
		line-height: var(--lh-snug);
		overflow-wrap: anywhere;
	}
	.meta {
		font-size: var(--t-sm);
		color: var(--ink2);
		overflow-wrap: anywhere;
	}
	.sum,
	.found {
		font-size: var(--t-sm);
		line-height: var(--lh-body);
		display: -webkit-box;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 3;
		line-clamp: 3;
		overflow: hidden;
	}
	.sum {
		color: var(--ink2);
	}
	/* Two lines of gear names; the item page lists them all. */
	.linked {
		display: -webkit-box;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		overflow: hidden;
	}
	.foot {
		display: flex;
		flex-direction: column;
		gap: var(--s-2);
		margin-top: auto;
	}
	.lamps {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
	}
	.tag {
		display: inline-flex;
		align-items: center;
		gap: var(--s-1h);
		min-height: 1.75rem;
		padding: var(--s-h) var(--s-2);
		border-radius: var(--r-xs);
		box-shadow: var(--ring-firm);
		font-size: var(--t-xs);
		font-weight: var(--w-bold);
		color: var(--ink2);
	}
	/* Search results on a phone: one compact row each. */
	@media (max-width: 639.98px) {
		.doc.row {
			gap: var(--s-1h);
			padding: var(--s-3) var(--s-4);
			border-radius: 0;
			box-shadow: none;
			background: transparent;
		}
		.doc.row .top {
			align-items: center;
		}
		.doc.row .where,
		.doc.row.current .foot,
		.doc.row .head .meta {
			display: none;
		}
		.doc.row .sum,
		.doc.row .found {
			-webkit-line-clamp: 2;
			line-clamp: 2;
		}
	}
</style>
