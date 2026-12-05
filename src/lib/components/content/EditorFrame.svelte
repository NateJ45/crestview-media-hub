<script lang="ts">
	// The one editor frame (page editor, guide editor, checklist editor, every content editor):
	// the main column holds the writing, a side column holds ONE "Details" card (state, when it
	// was last saved and by whom, when it went live and who put it there, who sees it), then a
	// Preview card if the screen has one, then any sharing. From 1100px they sit side by side with
	// the side column staying in view; below that the side column folds under the main one, and
	// below 640px the Details card is a closed <details> whose summary shows the state word.
	// Short values stay on one line (ellipsis, full words in the title); sentences wrap.
	// DESIGN.md "One editor frame".
	import type { Snippet } from 'svelte';
	import { Badge, Card } from '#lib/components/ui/index.js';

	type Tone = 'neutral' | 'info' | 'ok' | 'warn';

	let {
		state,
		saved = '',
		by = '',
		published = null,
		visibility,
		sharing,
		preview,
		previewWide = false,
		label = 'About this item',
		wide = false,
		bare = false,
		children
	}: {
		/** Published, draft, planned...: always words, the tone is extra. */
		state: { label: string; tone: Tone };
		/** "Last saved 5 minutes ago" (the leading "Last saved" is dropped beside its label). */
		saved?: string;
		/** Who saved it last. */
		by?: string;
		published?: { by: string; when: string } | null;
		/** Who can see it, in a sentence. */
		visibility: string;
		/** Sharing and other extras (a share panel, a link). */
		sharing?: Snippet;
		/** What readers will see: its own card in the side column (under the form on narrow screens). */
		preview?: Snippet;
		/** A preview that needs room (an email, a page): the side column is wider on a wide screen. */
		previewWide?: boolean;
		label?: string;
		/** A body that wants the room itself (the guide editor's Markdown view with the preview beside it): the side column waits for a 1536px window. */
		wide?: boolean;
		/** The frame sits in a screen with no page padding (the focused guide editor): the side column brings its own. */
		bare?: boolean;
		children: Snippet;
	} = $props();

	const when = $derived(
		saved.replace(/^(last )?saved\s+/i, '').replace(/^./, (c) => c.toUpperCase())
	);
</script>

{#snippet rows()}
	<dl>
		<dt>Status</dt>
		<dd><Badge tone={state.tone}>{state.label}</Badge></dd>
		{#if saved}
			<dt>Last saved</dt>
			<dd class="short" title={saved}>{when}</dd>
		{/if}
		{#if by}
			<dt>Edited by</dt>
			<dd class="short" title={by}>{by}</dd>
		{/if}
		{#if published}
			<dt>Published</dt>
			<dd class="short" title={published.when}>{published.when}</dd>
			<dt>Published by</dt>
			<dd class="short" title={published.by}>{published.by}</dd>
		{/if}
		<dt class="full">Who sees it</dt>
		<dd class="full">{visibility}</dd>
	</dl>
{/snippet}

<div class="frame" class:wide class:bare class:pw={previewWide}>
	<div class="main">{@render children()}</div>
	<aside class="side" aria-label={label} data-tour="editor-side">
		<div class="card-view">
			<Card pad="md" title="Details">{@render rows()}</Card>
		</div>
		<details class="fold">
			<summary>
				<span class="sum">Details</span>
				<Badge tone={state.tone}>{state.label}</Badge>
			</summary>
			<div class="fold-body">{@render rows()}</div>
		</details>
		{#if preview}
			<Card pad="md" title="Preview">{@render preview()}</Card>
		{/if}
		{#if sharing}
			<Card pad="md" title="Sharing">{@render sharing()}</Card>
		{/if}
	</aside>
</div>

<style>
	.frame {
		--side-w: 19rem;
		display: grid;
		gap: var(--gutter);
		align-items: start;
		min-width: 0;
	}
	.frame.pw {
		--side-w: 30rem;
	}
	.main {
		min-width: 0;
	}
	.bare .side {
		padding: var(--gutter);
	}
	.side {
		display: flex;
		flex-direction: column;
		gap: var(--gutter);
		min-width: 0;
	}
	/* The inspector list: label column in rem, so Large text widens it with the words. */
	dl {
		margin: 0;
		display: grid;
		grid-template-columns: minmax(0, max-content) minmax(0, 1fr);
		gap: var(--s-2) var(--s-3);
		align-items: center;
	}
	dt {
		color: var(--ink2);
		font-size: var(--t-sm);
		max-width: 7.5rem;
	}
	dd {
		margin: 0;
		min-width: 0;
	}
	/* Words are never cut in the side column ("Not saved y…"): they wrap. */
	dd.short {
		white-space: normal;
		overflow-wrap: anywhere;
	}
	/* A phone: the time and names wrap instead of being cut (Large text). */
	@media (max-width: 639.98px) {
		dd.short {
			white-space: normal;
			overflow-wrap: anywhere;
		}
	}
	dt.full,
	dd.full {
		grid-column: 1 / -1;
	}
	dt.full {
		max-width: none;
		margin-top: var(--s-2);
		padding-top: var(--s-3);
		border-top: 1px solid var(--ln);
	}
	dd.full {
		overflow-wrap: break-word;
	}
	.fold {
		display: none;
	}
	@media (max-width: 639.98px) {
		.card-view {
			display: none;
		}
		.fold {
			display: block;
			border: 1px solid var(--ln);
			border-radius: var(--r-sm);
			background: var(--sf);
		}
		.fold summary {
			display: flex;
			align-items: center;
			justify-content: space-between;
			gap: var(--s-3);
			min-height: var(--tap);
			padding: 0 var(--s-4);
			cursor: pointer;
			font-weight: var(--w-semi);
			border-radius: var(--r-sm);
		}
		.fold summary:focus-visible {
			outline: 3px solid var(--acc);
			outline-offset: 2px;
		}
		.fold-body {
			padding: var(--s-1) var(--s-4) var(--s-4);
		}
	}
	@media (min-width: 1024px) {
		/* The form keeps at least --measure-form-min beside the inspector; with less room the
		   inspector wraps under it (M25), never a squeezed form column. */
		.frame:not(.wide) {
			display: flex;
			flex-wrap: wrap;
		}
		.frame:not(.wide) .main {
			flex: 999 1 0;
			min-width: min(var(--measure-form-min), 100%);
		}
		.frame:not(.wide) .side {
			flex: 1 1 var(--side-w);
		}
		.frame:not(.wide) .side {
			position: sticky;
			top: calc(var(--rail-top, 0px) + var(--editor-top, 64px) + var(--s-4));
			max-height: calc(100vh - var(--rail-top, 0px) - var(--editor-top, 64px) - 32px);
			overflow-y: auto;
		}
	}
	@media (min-width: 1536px) /* raw-ok: third column needs this much width beside the preview; 1280 is too tight */ {
		.frame.wide {
			display: flex;
			flex-wrap: wrap;
		}
		.frame.wide .main {
			flex: 999 1 0;
			min-width: min(var(--measure-form-min), 100%);
		}
		.frame.wide .side {
			flex: 1 1 var(--side-w);
		}
		.frame.wide .side {
			position: sticky;
			top: calc(var(--fx-top, 64px) + var(--s-4));
			max-height: calc(100vh - var(--fx-top, 64px) - var(--s-6));
			overflow-y: auto;
		}
	}
</style>
