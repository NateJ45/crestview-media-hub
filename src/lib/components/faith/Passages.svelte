<script lang="ts">
	// Scripture in the NIV, only ever from API.Bible's cache (docs/CHAT-NEXT-PLAN.md section 6): the
	// words, Biblica's notice and "Text from API.Bible" under them. With nothing cached the reference
	// stands alone with a "read it in your Bible" line: never another translation. `read` sets the
	// words in the long-reading size so Large text enlarges them.
	import type { PassageView } from '#lib/faith/view.js';

	let { passages, read = false }: { passages: readonly PassageView[]; read?: boolean } = $props();
	const credits = $derived([
		...new Set(passages.flatMap((p) => (p.cached ? [p.cached.credit] : [])))
	]);
</script>

<div class="passages" class:read>
	{#each passages as p (p.ref)}
		<figure class="passage">
			<figcaption>{p.ref}</figcaption>
			{#if p.cached}
				<p class="words">{p.cached.text}</p>
			{:else}
				<p class="gap">Read it in your Bible.</p>
			{/if}
		</figure>
	{/each}
	{#if credits.length}
		<p class="credit">
			{credits.join(' ')} Text from
			<a href="https://api.bible" rel="noopener" target="_blank">API.Bible</a>.
		</p>
	{/if}
</div>

<style>
	.passages {
		display: grid;
		gap: var(--s-4);
		min-width: 0;
	}
	.passage {
		display: grid;
		gap: var(--s-1);
		min-width: 0;
		margin: 0;
	}
	figcaption {
		color: var(--ink2);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		letter-spacing: var(--track-caps);
	}
	.passages.read {
		gap: var(--s-6);
	}
	.words,
	.gap {
		margin: 0;
		color: var(--ink);
		font-size: var(--t-base);
		line-height: var(--lh-body);
		text-wrap: pretty;
		overflow-wrap: anywhere;
	}
	.read .words,
	.read .gap {
		font-size: var(--t-prayer);
		line-height: var(--lh-prayer);
	}
	.gap {
		color: var(--ink2);
	}
	.credit {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
		line-height: var(--lh-body);
	}
	.credit a {
		color: inherit;
		text-decoration: underline;
		text-underline-offset: 2px;
	}
</style>
