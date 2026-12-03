<script lang="ts">
	// The privacy page's words, read as plain text (privacyBlocks in #lib/privacy.js): headings,
	// paragraphs and lists as Svelte elements, never {@html}. {coordinators} is filled from the
	// Sheet's names. Used by /privacy and by the editor's preview, so both read the same.
	import { page } from '$app/state';
	import { fillTokens } from '#lib/blocks/tokens.js';
	import { coordinatorList } from '#lib/content/involved.js';
	import { privacyBlocks } from '#lib/privacy.js';

	let { body }: { body: string } = $props();
	const names = $derived(coordinatorList(page.data.coordinators) || 'a leader');
	const blocks = $derived(privacyBlocks(fillTokens(body, { coordinators: names })));
</script>

<div class="privacy-body">
	{#each blocks as b, i (i)}
		{#if b.kind === 'heading'}
			<h2>{b.text}</h2>
		{:else if b.kind === 'para'}
			<p>{b.text}</p>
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
	}
	.privacy-body > :global(* + h2) {
		margin-top: var(--pub-stack-2);
	}
	p,
	li {
		text-wrap: pretty;
	}
	ul {
		display: grid;
		gap: var(--s-3);
		padding-left: 1.25em;
	}
</style>
