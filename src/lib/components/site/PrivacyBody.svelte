<script lang="ts">
	// The privacy page's words, read as plain text (privacyBlocks in #lib/privacy.js): headings,
	// paragraphs and lists as Svelte elements, never {@html}. {coordinators} is filled from the
	// Sheet's names. Used by /privacy and by the editor's preview, so both read the same. Each
	// heading has a stable id from its words (privacyOutline), for "On this page"; a short opening
	// paragraph is drawn as the gist, and a long one as an ordinary paragraph.
	import { page } from '$app/state';
	import { fillTokens } from '#lib/blocks/tokens.js';
	import { coordinatorList } from '#lib/content/involved.js';
	import { privacyBlocks } from '#lib/privacy.js';
	import { privacyOutline } from '#lib/privacy-outline.js';

	let { body }: { body: string } = $props();
	const names = $derived(coordinatorList(page.data.coordinators) || 'a leader');
	const blocks = $derived(
		privacyOutline(privacyBlocks(fillTokens(body, { coordinators: names }))).blocks
	);
</script>

<div class="privacy-body">
	{#each blocks as b, i (i)}
		{#if b.kind === 'heading'}
			<h2 id={b.id}>{b.text}</h2>
		{:else if b.kind === 'para'}
			<p class:gist={b.gist}>{b.text}</p>
		{:else}
			<ul>
				{#each b.items as item, j (j)}<li>{item}</li>{/each}
			</ul>
		{/if}
	{/each}
</div>

<style>
	.privacy-body {
		max-width: 40rem;
		font-size: var(--t-base);
		line-height: var(--lh-read);
	}
	.privacy-body > :global(*) {
		margin: 0;
	}
	.privacy-body > :global(* + *) {
		margin-top: var(--pub-stack-1);
	}
	h2 {
		font-size: var(--t-xl);
		font-weight: var(--w-semi);
		line-height: var(--lh-head);
		letter-spacing: var(--track-head);
		text-wrap: balance;
		scroll-margin-top: var(--pub-anchor);
	}
	.privacy-body > :global(* + h2) {
		margin-top: var(--pub-stack-2);
	}
	p,
	li {
		text-wrap: pretty;
	}
	/* The gist: the page in a breath, one step up from the words under it. */
	.gist {
		font-size: var(--t-md);
		font-weight: var(--w-medium);
		line-height: var(--lh-body);
		color: var(--pub-ink);
	}
	ul {
		display: grid;
		gap: var(--s-3);
		padding-left: 1.25em;
	}
</style>
