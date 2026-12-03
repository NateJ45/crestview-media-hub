<script lang="ts">
	// Learn: one start-here video per job, as big cards. A swipe row with buttons on a phone,
	// four across from 1024px.
	import type { GuidesBlock } from '#lib/blocks/types.js';
	import { nearestTile } from '#lib/blocks/gallery.js';
	import Icon from '#lib/components/Icon.svelte';
	import GuideCard from '#lib/components/public/GuideCard.svelte';
	import SectionHeader from '#lib/components/ui/SectionHeader.svelte';
	import { jobsByTeam } from '#lib/content/hub.js';
	import { startHere } from '#lib/content/learn.js';
	import { page } from '$app/state';
	import { linksOf } from '#lib/training-links-page.js';

	let { block }: { block: GuidesBlock } = $props();
	const headId = $derived(`${block.id}-h`);
	// The public guides still cover the AV team; the Creative team comes with its own pages.
	const cards = jobsByTeam('av')
		.map((job) => ({ job, guide: startHere(job.key, linksOf(page.data).guides) }))
		.filter((c) => c.guide);

	let row = $state<HTMLElement>();
	let current = $state(0);
	const offsets = () => {
		const kids = [...(row?.children ?? [])] as HTMLElement[];
		return kids.map((k) => k.offsetLeft - kids[0].offsetLeft);
	};
	const onScroll = () => {
		if (row) current = nearestTile(offsets(), row.scrollLeft);
	};
	function step(by: -1 | 1) {
		if (!row) return;
		onScroll();
		const o = offsets();
		const to = Math.max(0, Math.min(o.length - 1, current + by));
		const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
		row.scrollTo({ left: o[to], behavior: calm ? 'auto' : 'smooth' });
	}
</script>

<section class="block" aria-labelledby={headId}>
	<SectionHeader
		display
		id={headId}
		title={block.title}
		lede={block.lede}
		link={block.link ?? undefined}
	/>
	<div class="start" bind:this={row} onscroll={onScroll} role="list">
		{#each cards as c (c.job.key)}
			<div class="cell" role="listitem">
				<GuideCard guide={c.guide!} job={c.job.key} />
			</div>
		{/each}
	</div>
	{#if cards.length > 1}
		<div class="pager">
			<p class="count" aria-live="polite">{current + 1} / {cards.length}</p>
			<div class="pager-btns">
				<button
					type="button"
					class="pbtn"
					aria-label="Previous video"
					disabled={current === 0}
					onclick={() => step(-1)}
				>
					<Icon name="arrow-left" size={20} stroke={2.2} />
				</button>
				<button
					type="button"
					class="pbtn"
					aria-label="Next video"
					disabled={current >= cards.length - 1}
					onclick={() => step(1)}
				>
					<Icon name="arrow-right" size={20} stroke={2.2} />
				</button>
			</div>
		</div>
	{/if}
</section>

<style>
	.block {
		display: grid;
		gap: var(--pub-stack-2);
	}
	/* Phone: a swipe row, so four videos take one screen, not four. */
	.start {
		display: flex;
		gap: var(--pub-grid-gap);
		margin-inline: calc(-1 * var(--pub-gutter));
		padding-inline: var(--pub-gutter);
		overflow-x: auto;
		scroll-snap-type: x mandatory;
		scroll-padding-inline: var(--pub-gutter);
		scrollbar-width: none;
		overscroll-behavior-x: contain;
	}
	.start::-webkit-scrollbar {
		display: none;
	}
	.cell {
		display: flex;
		flex: none;
		width: min(82vw, 340px);
		scroll-snap-align: start;
	}
	.cell > :global(a) {
		width: 100%;
	}
	.pager {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-3);
	}
	.count {
		margin: 0;
		font-size: var(--t-sm);
		color: var(--pub-quiet);
		font-variant-numeric: tabular-nums;
	}
	.pager-btns {
		display: flex;
		gap: var(--s-2);
	}
	.pbtn {
		display: inline-grid;
		place-items: center;
		width: var(--tap);
		height: var(--tap);
		border: 1px solid var(--pub-rule);
		border-radius: var(--r-pill);
		background: var(--sf);
		color: var(--pub-ink);
		cursor: pointer;
		transition: transform var(--dur-1) var(--ease-out);
	}
	.pbtn:active:not(:disabled) {
		transform: scale(0.96);
	}
	.pbtn:disabled {
		opacity: 0.4;
		cursor: default;
	}

	@media (min-width: 720px) {
		.start {
			display: grid;
			grid-template-columns: repeat(2, minmax(0, 1fr));
			gap: var(--pub-stack-2) var(--pub-grid-gap);
			margin-inline: 0;
			padding-inline: 0;
			overflow: visible;
		}
		.cell {
			width: auto;
		}
		.pager {
			display: none;
		}
	}
	@media (min-width: 1024px) {
		.start {
			grid-template-columns: repeat(4, minmax(0, 1fr));
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.pbtn {
			transition: none;
		}
	}
</style>
