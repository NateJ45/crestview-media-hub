<script lang="ts">
	// The Daily Office, full screen: a reading view over the frame with large type, one office at a
	// time. Public-domain words (the 1979 Book of Common Prayer, Rite Two); the lessons are the NIV.
	// Close returns to home. Reading size is the long-reading token, so Large text enlarges it.
	import { Button } from '#lib/components/ui/index.js';
	import Passages from '#lib/components/faith/Passages.svelte';
	import type { PageData } from '../../../routes/(team)/my/office/$types';

	let { data }: { data: PageData } = $props();
	const r = $derived(data.reading);
</script>

<div class="office" role="region" aria-label="Daily Office">
	<header class="bar">
		<nav aria-label="Offices">
			{#each data.offices as o (o.id)}
				<a href="?office={o.id}" aria-current={o.id === data.id ? 'page' : undefined}>{o.name}</a>
			{/each}
		</nav>
		<Button href="/my" variant="secondary" size="sm">Close</Button>
	</header>

	<article class="sheet">
		{#if r}
			<h1>{r.name}</h1>
			<p class="when">{r.label}</p>
			{#each r.office.parts as part, i (i)}
				<section>
					{#if part.heading}<h2>{part.heading}</h2>{/if}
					<p class="text">{part.text}</p>
				</section>
			{/each}
			{#if r.psalms.length}
				<section>
					<h2>The psalms</h2>
					{#each r.psalms as p (p.n)}
						<h3>Psalm {p.n}{p.title ? `, ${p.title}` : ''}</h3>
						<p class="text">{p.text}</p>
					{/each}
					<p class="src">The Psalter of the Book of Common Prayer, 1979.</p>
				</section>
			{/if}
			{#if r.lessons.length}
				<section>
					<h2>The lessons</h2>
					<Passages passages={r.lessons} read />
				</section>
			{/if}
			{#if r.collect}
				<section>
					<h2>{r.collect.title || 'The collect of the week'}</h2>
					<p class="text">{r.collect.text}</p>
				</section>
			{/if}
			<p class="src">From the Book of Common Prayer (1979), Rite Two.</p>
		{:else}
			<h1>{data.offices.find((o) => o.id === data.id)?.name}</h1>
			<p class="text">This office has not been added to the hub yet.</p>
		{/if}
	</article>
</div>

<style>
	.office {
		position: fixed;
		inset: 0;
		z-index: var(--z-popover);
		display: grid;
		grid-template-rows: auto minmax(0, 1fr);
		background: var(--bg);
		color: var(--ink);
	}
	.bar {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-2) var(--s-4);
		padding: var(--s-3) var(--s-4);
		border-bottom: 1px solid var(--ln);
	}
	nav {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-1) var(--s-4);
	}
	nav a {
		display: inline-flex;
		align-items: center;
		min-height: 40px;
		color: var(--ink2);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		text-decoration: none;
	}
	nav a[aria-current='page'] {
		color: var(--ink);
		text-decoration: underline;
		text-decoration-thickness: 2px;
		text-underline-offset: 6px;
	}
	@media (pointer: coarse) {
		nav a {
			min-height: 44px;
		}
	}
	.sheet {
		overflow-y: auto;
		padding: var(--s-6) var(--s-4) var(--s-8);
		justify-self: center;
		width: min(100%, 42rem);
		min-width: 0;
	}
	h1 {
		margin: 0;
		font-size: var(--t-xl);
		font-weight: var(--w-semi);
	}
	h2 {
		margin: var(--s-6) 0 var(--s-2);
		font-size: var(--t-lg);
		font-weight: var(--w-semi);
	}
	h3 {
		margin: var(--s-4) 0 var(--s-1);
		font-size: var(--t-base);
		font-weight: var(--w-semi);
	}
	.when {
		margin: var(--s-1) 0 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.text {
		margin: 0 0 var(--s-3);
		font-size: var(--t-read);
		line-height: var(--lh-read);
		white-space: pre-line;
		overflow-wrap: anywhere;
		text-wrap: pretty;
	}
	.src {
		margin: var(--s-4) 0 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
</style>
