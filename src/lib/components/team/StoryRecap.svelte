<script lang="ts">
	// "Your month" / "Your year": your own served days as a few sentences and a row of figures
	// (DESIGN.md "Your story"). Own numbers only, no ranking, no streak, nothing red, and an empty
	// month is said kindly. The month and year are two views of one page (`ui/Tabs`).
	import { Bento, BentoTile, Card, PageHeader, Tabs } from '#lib/components/ui/index.js';
	import { pluralWord } from '#lib/format.js';
	import type { Story } from '#lib/story.js';

	let { story }: { story: Story } = $props();
	const tabs = [
		{ href: '/my/story?range=month', label: 'This month' },
		{ href: '/my/story?range=year', label: 'This year' }
	];
	const current = $derived(story.range === 'year' ? tabs[1].href : tabs[0].href);
</script>

<PageHeader title="Your {story.range}" lede="Only your own Sundays. Nobody else sees this." />
<Tabs items={tabs} {current} label="Month or year" stay />

<div class="story">
	<Card sem="year" title={story.label}>
		<ul class="lines">
			{#each story.lines as l (l)}<li>{l}</li>{/each}
		</ul>
	</Card>
	{#if story.served || story.ahead}
		<Bento layout="year-3" label="Your {story.range} in numbers">
			<BentoTile
				area="a"
				surface="inset"
				label="Served"
				value={story.served}
				unit={pluralWord(story.served, 'Sunday')}
			/>
			<BentoTile
				area="b"
				surface="inset"
				label="Still ahead"
				value={story.ahead}
				unit={pluralWord(story.ahead, 'Sunday')}
			/>
			<BentoTile
				area="c"
				surface="inset"
				label="Jobs"
				value={story.jobs.length}
				unit={pluralWord(story.jobs.length, 'job')}
				hint={story.jobs.map((j) => j.word).join(', ')}
			/>
		</Bento>
	{/if}
	<p class="back"><a href="/my/learn/progress">Your level and badges</a></p>
</div>

<style>
	.story {
		display: grid;
		gap: var(--s-4);
		min-width: 0;
		max-width: 48rem;
	}
	.lines {
		display: grid;
		gap: var(--s-2);
		margin: 0;
		padding: 0;
		list-style: none;
		font-size: var(--t-read);
		line-height: var(--lh-read);
		text-wrap: pretty;
	}
	.back {
		margin: 0;
		font-size: var(--t-sm);
	}
	.back a {
		display: inline-flex;
		align-items: center;
		min-height: 40px;
		color: var(--ink);
		font-weight: var(--w-semi);
		text-decoration: underline;
		text-underline-offset: 3px;
	}
</style>
