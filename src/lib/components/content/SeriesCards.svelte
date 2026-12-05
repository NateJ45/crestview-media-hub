<script lang="ts">
	// What we are preaching and when: a read-only list of the series running or coming up, with
	// the finished artwork once it is done. Leaders edit it under Sunday prep.
	import { Card, EmptyState, PageHeader } from '#lib/components/ui/index.js';
	import { dayWords } from '#lib/prep.js';
	import type { SeriesCardsData } from '#lib/prep.js';

	let { data }: { data: SeriesCardsData } = $props();
</script>

<svelte:head><title>Series · Crestview Media Team</title></svelte:head>

<div class="page-wrap page-col">
	<PageHeader title="Series" lede="What we are preaching and when." />

	{#if data.series.length}
		<ul class="grid">
			{#each data.series as s (s.id)}
				<li>
					<Card title={s.title} figure={s.state === 'now' ? 'Now' : 'Coming up'} pad="md">
						{#if s.art}
							<img
								class="art"
								src={s.art.src}
								alt={s.art.alt}
								width={s.art.width}
								height={s.art.height}
								loading="lazy"
							/>
						{/if}
						<p class="when">{dayWords(s.firstSunday)} to {dayWords(s.lastSunday)}</p>
						<p class="who">{s.preachers ? `Preaching: ${s.preachers}` : 'Preachers not set yet'}</p>
					</Card>
				</li>
			{/each}
		</ul>
	{:else}
		<EmptyState title="No series set yet" icon="calendar">
			When the leaders add the next series it shows here.
		</EmptyState>
	{/if}
</div>

<style>
	.grid {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(16rem, 1fr));
		gap: var(--gutter);
	}
	.art {
		display: block;
		width: 100%;
		height: auto;
		border-radius: var(--r-sm);
		margin-bottom: var(--s-3);
	}
	.when,
	.who {
		margin: 0;
	}
	.who {
		font-size: var(--t-sm);
		color: var(--ink3);
	}
</style>
