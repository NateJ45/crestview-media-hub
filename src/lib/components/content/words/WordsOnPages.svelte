<script lang="ts">
	// Under the search on Website and words: every place on the public pages that says what was typed,
	// each opening the editor on that very field (`/admin/pages/find`). For people who may edit pages;
	// the list below it still narrows by name. DESIGN.md "Page editor", Edit from the page.
	import { Card, ListRow } from '#lib/components/ui/index.js';
	import { withFrom } from '#lib/back-link.js';
	import type { Found } from '#lib/blocks/find.js';

	let { q, count = $bindable(0) }: { q: string; count?: number } = $props();

	const NONE: { hits: Found[]; more: number } = { hits: [], more: 0 };
	let found = $state.raw(NONE);
	const words = $derived(q.trim());
	// The way back from the editor: this page, with the search still in it.
	const back = $derived(`/admin/content?q=${encodeURIComponent(words)}`);

	$effect(() => {
		const ask = words;
		if (ask.length < 3) {
			found = NONE;
			return;
		}
		const stop = new AbortController();
		// A moment after the last letter, so a word being typed is asked for once.
		const wait = setTimeout(async () => {
			try {
				const r = await fetch(`/admin/pages/find?q=${encodeURIComponent(ask)}`, {
					signal: stop.signal
				});
				if (r.ok) found = await r.json();
			} catch {
				// Offline, or they typed on: the list below still answers.
			}
		}, 250);
		return () => {
			clearTimeout(wait);
			stop.abort();
		};
	});
	$effect(() => {
		count = found.hits.length;
	});
</script>

{#if found.hits.length}
	<Card title="Said on the pages" titleId="g-said" sem="pages" pad="flush">
		<ul class="ui-list" aria-labelledby="g-said">
			{#each found.hits as h (h.href + h.text)}
				<ListRow
					title={h.text}
					titleLines="all"
					href={withFrom(h.href, back)}
					facts={[h.page, h.section]}
				/>
			{/each}
		</ul>
		{#if found.more}
			<p class="more">And {found.more} more. Add a word to narrow it.</p>
		{/if}
	</Card>
{/if}

<style>
	.more {
		margin: 0;
		padding: var(--s-3) var(--s-4);
		border-top: 1px solid var(--ln);
		color: var(--ink2);
		font-size: var(--t-sm);
	}
</style>
