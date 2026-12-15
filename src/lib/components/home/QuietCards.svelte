<script lang="ts">
	// The quiet cards under the dates (owner, 2026-12-15): at most four, each one thing with one link,
	// drawn only when there is something real to say. Flat hairline surface, a small grey caps
	// label, no icon tile, no badge or level (those stay on Learn). Picked in
	// `src/lib/home/home-cards.ts`; docs/DESIGN.md "Home, the calm page".
	import type { HomeCard } from '#lib/home/home-cards.js';
	import HomeSection from './HomeSection.svelte';

	let { cards }: { cards: HomeCard[] } = $props();
</script>

{#if cards.length}
	<div class="row" data-tour="home-cards">
		{#each cards as c (c.id)}
			<HomeSection
				title={c.label}
				link={c.id === 'learn' || c.id === 'news' ? { href: c.href, label: c.action } : undefined}
			>
				<div class="card">
					{#if c.lines}
						<ul>
							{#each c.lines as l (l.text)}
								<li>
									<a href={l.href}>
										<span class="t">{l.text}</span>
										<span class="m">{l.meta}</span>
									</a>
								</li>
							{/each}
						</ul>
					{:else if c.links}
						<ul>
							{#each c.links as l (l.href + l.label)}
								<li>
									<a class="plain" href={l.href}><span class="t">{l.label}</span></a>
								</li>
							{/each}
						</ul>
					{:else}
						<a class="one" href={c.href}>
							<span class="t">{c.title}</span>
							<span class="m">{c.meta}</span>
						</a>
					{/if}
				</div>
			</HomeSection>
		{/each}
	</div>
{/if}

<style>
	.row {
		padding-top: var(--s-2);
		display: grid;
		gap: var(--s-6) var(--gutter);
		grid-template-columns: minmax(0, 1fr);
	}
	@media (min-width: 640px) {
		.row {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}
	@media (min-width: 1280px) {
		.row {
			grid-template-columns: repeat(
				auto-fit,
				minmax(16rem, 1fr)
			); /* raw-ok: cards share the width */
		}
	}
	/* Headers with and without a link stand the same height, so the cards start level. */
	.row :global(.hd) {
		min-height: var(--s-6);
	}
	.card {
		background: var(--sf);
		box-shadow: var(--ring);
		border-radius: var(--r-lg);
		overflow: hidden;
	}
	ul {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	li + li {
		border-top: var(--ring-w-1) solid var(--ln);
	}
	a {
		display: grid;
		gap: var(--s-1);
		padding: var(--s-3) var(--s-4);
		min-height: 3.5rem;
		color: var(--ink);
		text-decoration: none;
		align-content: center;
	}
	a:hover {
		background: var(--sf2);
	}
	a:focus-visible {
		outline: var(--ring-w-2) solid var(--acc);
		outline-offset: calc(-1 * var(--ring-w-2));
	}
	.t {
		font-size: var(--t-base);
		overflow-wrap: anywhere;
	}
	.m {
		font-size: var(--t-sm);
		color: var(--ink2);
	}
</style>
