<script lang="ts">
	// The one editor frame (page editor, guide editor, checklist editor): the main column
	// holds the writing, a side column holds the item's status (published or draft, who and
	// when), who can see it, and any sharing. From 1100px they sit side by side with the side
	// column staying in view; below that the side column folds under the main one. The "Last
	// saved ..." words belong beside the Save action in the header (ContentEditor `status`);
	// the same words show here so a phone, where the header wraps, still has them. DESIGN.md
	// "One editor frame".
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
		label = 'About this item',
		wide = false,
		bare = false,
		children
	}: {
		/** Published, draft, planned...: always words, the tone is extra. */
		state: { label: string; tone: Tone };
		/** "Last saved 5 minutes ago". */
		saved?: string;
		/** Who saved it last. */
		by?: string;
		published?: { by: string; when: string } | null;
		/** Who can see it, in a sentence. */
		visibility: string;
		/** Sharing and other extras (a share panel, a link). */
		sharing?: Snippet;
		label?: string;
		/** A body that wants the room itself (the guide editor's Markdown view with the preview beside it): the side column waits for a 1536px window. */
		wide?: boolean;
		/** The frame sits in a screen with no page padding (the focused guide editor): the side column brings its own. */
		bare?: boolean;
		children: Snippet;
	} = $props();
</script>

<div class="frame" class:wide class:bare>
	<div class="main">{@render children()}</div>
	<aside class="side" aria-label={label} data-tour="editor-side">
		<Card pad="md" title="Status">
			<p class="state"><Badge tone={state.tone}>{state.label}</Badge></p>
			{#if saved}<p class="saved">{saved}</p>{/if}
			<dl>
				{#if by}
					<div>
						<dt>Edited by</dt>
						<dd>{by}</dd>
					</div>
				{/if}
				{#if published}
					<div>
						<dt>Published</dt>
						<dd>By {published.by}, {published.when}</dd>
					</div>
				{/if}
			</dl>
		</Card>
		<Card pad="md" title="Who sees it">
			<p class="vis">{visibility}</p>
		</Card>
		{#if sharing}
			<Card pad="md" title="Sharing">{@render sharing()}</Card>
		{/if}
	</aside>
</div>

<style>
	.frame {
		display: grid;
		gap: var(--gutter);
		align-items: start;
		min-width: 0;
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
	.state {
		margin: 0 0 var(--s-3);
	}
	.saved {
		margin: 0 0 var(--s-3);
	}
	dl {
		margin: 0;
		display: grid;
		gap: var(--s-2);
	}
	dl div {
		display: grid;
		grid-template-columns: 7rem minmax(0, 1fr);
		gap: var(--s-2);
	}
	dt {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	dd {
		margin: 0;
		min-width: 0;
		overflow-wrap: anywhere;
	}
	.vis {
		margin: 0;
	}
	@media (min-width: 1100px) {
		.frame:not(.wide) {
			grid-template-columns: minmax(0, 1fr) 19rem;
		}
		.frame:not(.wide) .side {
			position: sticky;
			top: calc(var(--rail-top, 0px) + 80px);
		}
	}
	@media (min-width: 1536px) {
		.frame.wide {
			grid-template-columns: minmax(0, 1fr) 19rem;
		}
		.frame.wide .side {
			position: sticky;
			top: calc(var(--fx-top, 64px) + var(--s-4));
		}
	}
</style>
