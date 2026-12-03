<script lang="ts">
	// The daily verse beside the greeting on My Sundays (DESIGN.md "Daily verse"): one short verse
	// about serving, picked by the church's date (`verseFor`), the same for everyone. Quiet: sans
	// like the rest of the app, a sky rule beside it, never a card or a button. The reference says
	// the list's translation ("Psalm 37:5, NIV"); a credit line, when the translation needs one,
	// sits under it in small type (the NIV's Biblica notice). Words fetched from API.Bible
	// (`via`, server/bible-api.ts) also link to it, as its Starter plan asks.
	import EditThis from '#lib/components/content/EditThis.svelte';
	import { editLinkFor } from '#lib/content-registry.js';
	import { page } from '$app/state';
	import { verseCaption, type Verse } from '#lib/daily-verse.js';

	let { verse }: { verse: Verse } = $props();
	const edit = $derived(editLinkFor('verses', page.data.myRoles));
</script>

<figure class="verse">
	<blockquote>
		<p>{verse.text}</p>
	</blockquote>
	<figcaption>
		<cite>{verseCaption(verse)}</cite>
		{#if edit}<EditThis href={edit} label="Edit verses" />{/if}
		{#if verse.credit || verse.via}
			<small class="credit">
				{verse.credit}{#if verse.via}
					Text from <a href="https://api.bible" rel="noopener" target="_blank">API.Bible</a>.{/if}
			</small>
		{/if}
	</figcaption>
</figure>

<style>
	.verse {
		display: grid;
		gap: var(--s-1);
		min-width: 0;
		max-width: 38rem;
		margin: 0;
		padding-left: var(--s-3);
		border-left: 3px solid var(--sky);
	}
	blockquote {
		margin: 0;
	}
	p {
		margin: 0;
		color: var(--ink);
		font-size: var(--t-base);
		line-height: var(--lh-body);
		text-wrap: pretty;
	}
	figcaption {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-1) var(--s-3);
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	/* The publisher's notice on its own line under the reference. */
	.credit {
		flex-basis: 100%;
		font-size: var(--t-sm);
		line-height: var(--lh-body);
	}
	.credit a {
		color: inherit;
		text-decoration: underline;
		text-underline-offset: 2px;
	}
	cite {
		font-style: normal;
		font-weight: var(--w-semi);
	}
</style>
