<script lang="ts">
	// "Your month" / "Your year": your own served days as a few sentences beside the figures they
	// come from (DESIGN.md "Your story"). Own numbers only, no ranking, no streak, nothing red,
	// and an empty month is said kindly. The first sentence is the lead; the figures are rows (a
	// word, a number), one a job served, and a row with nothing to count is left out. The month
	// and year are two views of one page (`ui/Tabs`).
	import { Card, FootLink, JobCell, PageHeader, Tabs } from '#lib/components/ui/index.js';
	import { pluralWord } from '#lib/format.js';
	import type { Story } from '#lib/story.js';

	let { story }: { story: Story } = $props();
	const tabs = [
		{ href: '/my/story?range=month', label: 'This month' },
		{ href: '/my/story?range=year', label: 'This year' }
	];
	const current = $derived(story.range === 'year' ? tabs[1].href : tabs[0].href);
	const lead = $derived(story.lines[0]);
	const rest = $derived(story.lines.slice(1));
	const figures = $derived(
		[
			{ word: 'Served', n: story.served, unit: pluralWord(story.served, 'Sunday') },
			{ word: 'Still ahead', n: story.ahead, unit: pluralWord(story.ahead, 'Sunday') }
		].filter((f) => f.n > 0)
	);
	const numbers = $derived(figures.length > 0 || story.jobs.length > 0 || !!story.busiest);
</script>

<div class="page-wrap page-col">
	<PageHeader
		title="Your {story.range}"
		lede="Only your own Sundays. Nobody else sees this."
		back={{ href: '/my', label: 'My Schedule' }}
	/>
	<Tabs items={tabs} {current} label="Month or year" stay />

	<div class="dash">
		<Card class={numbers ? 's-7 m-12' : 's-12 m-12'} sem="year" title={story.label}>
			<div class="words">
				{#if lead}<p class="lead">{lead}</p>{/if}
				{#if rest.length}
					<ul class="lines">
						{#each rest as l (l)}<li>{l}</li>{/each}
					</ul>
				{/if}
			</div>
			<FootLink href="/my/learn/progress" label="Your level and badges" />
		</Card>
		{#if numbers}
			<Card class="s-5 m-12" sem="year" title="In numbers" pad="flush">
				<dl class="figures">
					{#each figures as f (f.word)}
						<div class="row">
							<dt>{f.word}</dt>
							<dd><strong>{f.n}</strong> {f.unit}</dd>
						</div>
					{/each}
					{#each story.jobs as j (j.job)}
						<div class="row">
							<dt><JobCell job={j.job} name={j.word} /></dt>
							<dd><strong>{j.count}</strong> {pluralWord(j.count, 'Sunday')}</dd>
						</div>
					{/each}
					{#if story.busiest}
						<div class="row">
							<dt>Fullest month</dt>
							<dd><strong>{story.busiest.name}</strong> ({story.busiest.count})</dd>
						</div>
					{/if}
				</dl>
			</Card>
		{/if}
	</div>
</div>

<style>
	.words {
		display: grid;
		gap: var(--s-3);
		max-width: 40rem;
	}
	.lead {
		margin: 0;
		font-size: var(--t-xl);
		font-weight: var(--w-semi);
		line-height: var(--lh-snug);
		text-wrap: balance;
	}
	.lines {
		display: grid;
		gap: var(--s-2);
		margin: 0;
		padding: 0;
		list-style: none;
		color: var(--ink2);
		font-size: var(--t-read);
		line-height: var(--lh-read);
		text-wrap: pretty;
	}
	.figures {
		display: grid;
		margin: 0;
	}
	.row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-4);
		min-height: var(--row-table);
		padding: var(--s-2) var(--card-pad);
		border-bottom: 1px solid var(--ln);
	}
	.row:last-child {
		border-bottom: 0;
	}
	dt {
		color: var(--ink2);
	}
	dd {
		margin: 0;
		text-align: end;
		font-variant-numeric: tabular-nums;
	}
	dd strong {
		font-family: var(--font-num);
		font-size: var(--t-md);
	}
</style>
