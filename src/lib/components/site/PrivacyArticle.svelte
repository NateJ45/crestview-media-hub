<script lang="ts">
	// The privacy page as a reader sees it: the heading, when it last changed, "On this page" and
	// then the words (PrivacyBody). /privacy draws it as a page; the editor's preview draws it
	// `inset` (no page padding, no date, no contents). With three or more headings the contents
	// are a closed fold on a phone and a sticky rail beside the words from 1024px; the words keep
	// their 40rem measure either way. Spacing is the --pub-* scale only (DESIGN.md "Privacy page").
	import type { Snippet } from 'svelte';
	import { page } from '$app/state';
	import Icon from '#lib/components/Icon.svelte';
	import { fillTokens } from '#lib/blocks/tokens.js';
	import { coordinatorList } from '#lib/content/involved.js';
	import { privacyBlocks, privacyDate } from '#lib/privacy.js';
	import { privacyOutline } from '#lib/privacy-outline.js';
	import PrivacyBody from './PrivacyBody.svelte';

	let {
		title,
		body,
		updatedAt = null,
		inset = false,
		extra
	}: {
		title: string;
		body: string;
		updatedAt?: string | null;
		inset?: boolean;
		/** Under the date, for "Edit" on the public page. */
		extra?: Snippet;
	} = $props();

	// The same reading as PrivacyBody (tokens filled first), so the ids match its headings.
	const names = $derived(coordinatorList(page.data.coordinators) || 'a leader');
	const contents = $derived(
		inset ? [] : privacyOutline(privacyBlocks(fillTokens(body, { coordinators: names }))).contents
	);
</script>

{#snippet links()}
	<ol>
		{#each contents as c (c.id)}
			<li><a href="#{c.id}">{c.text}</a></li>
		{/each}
	</ol>
{/snippet}

<article class="privacy" class:inset class:has-toc={contents.length > 0}>
	<header class="head">
		<!-- One h1 a page: as a preview inside an admin page the title is an h2 under that page's own. -->
		<svelte:element this={inset ? 'h2' : 'h1'} class="title">{title}</svelte:element>
		{#if updatedAt}
			<p class="when">
				Last changed <time datetime={updatedAt}>{privacyDate(updatedAt)}</time>
			</p>
		{/if}
		{@render extra?.()}
	</header>
	{#if contents.length}
		<!-- One of the two is shown: the fold under 1024px, the rail from there. -->
		<details class="toc fold">
			<summary>
				<span>On this page</span>
				<span class="glyph" aria-hidden="true"><Icon name="plus" size={18} /></span>
			</summary>
			{@render links()}
		</details>
		<nav class="toc rail" aria-label="On this page">
			<p class="rail-h">On this page</p>
			{@render links()}
		</nav>
	{/if}
	<div class="words"><PrivacyBody {body} /></div>
</article>

<style>
	.privacy {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--pub-stack-2);
		width: 100%;
		max-width: var(--pub-max);
		margin-inline: auto;
		padding: calc(var(--topline-h) + var(--pub-section-tight)) var(--pub-gutter)
			max(var(--pub-section), var(--dock-clear));
		color: var(--pub-ink);
	}
	.inset {
		padding: 0;
		gap: var(--pub-stack-1);
	}
	.head {
		display: grid;
		gap: var(--pub-stack-1);
		max-width: 40rem;
	}
	.head > :global(*) {
		margin: 0;
	}
	.title {
		font-size: var(--pub-display-2);
		line-height: var(--lh-tight);
		letter-spacing: var(--track-tight);
		text-wrap: balance;
	}
	.inset .title {
		font-size: var(--t-2xl);
	}
	.when {
		color: var(--pub-quiet);
		font-size: var(--t-sm);
	}
	.words {
		min-width: 0;
	}

	/* ---------- On this page ---------- */
	.toc ol {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
	}
	.toc a {
		display: flex;
		align-items: center;
		min-height: var(--tap);
		padding-block: var(--s-1);
		color: var(--pub-ink);
		text-decoration: none;
		line-height: var(--lh-head);
	}
	@media (hover: hover) {
		.toc a:hover {
			text-decoration: underline;
			text-underline-offset: 0.2em;
		}
	}
	.toc a:focus-visible,
	summary:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 2px;
	}
	.fold {
		max-width: 40rem;
		border-block: 1px solid var(--pub-rule);
	}
	summary {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-3);
		min-height: var(--row-list);
		font-weight: var(--w-semi);
		cursor: pointer;
		list-style: none;
	}
	summary::-webkit-details-marker {
		display: none;
	}
	.glyph {
		display: grid;
		place-items: center;
		color: var(--pub-quiet);
		transition: transform var(--dur-2) var(--ease-out);
	}
	.fold[open] .glyph {
		transform: rotate(45deg);
	}
	.fold ol {
		padding-bottom: var(--s-3);
	}
	.rail {
		display: none;
	}
	.rail-h {
		margin: 0 0 var(--s-2);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		color: var(--pub-quiet);
	}
	.rail a {
		min-height: var(--btn-h);
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	/* From 1024px: the contents are a sticky rail on the left, the words keep their measure. */
	@media (min-width: 1024px) {
		.has-toc {
			grid-template-columns: 14rem minmax(0, 1fr);
			column-gap: var(--pub-stack-3);
		}
		.has-toc .head {
			grid-column: 2;
		}
		.has-toc .words {
			grid-column: 2;
		}
		.has-toc .fold {
			display: none;
		}
		.has-toc .rail {
			display: block;
			grid-column: 1;
			grid-row: 2;
			align-self: start;
			position: sticky;
			top: var(--sticky-top);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.glyph {
			transition: none;
		}
	}
</style>
