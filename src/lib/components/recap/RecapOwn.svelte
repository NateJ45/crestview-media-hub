<script lang="ts">
	// One volunteer's own recap: what they did, what went well and any thanks. Nothing missing is
	// listed, so nothing here can read as a telling-off.
	import Icon from '../Icon.svelte';
	import { Card } from '../ui/index.js';
	import DateTile from '../team/DateTile.svelte';
	import RecapNext from './RecapNext.svelte';
	import { jobWords } from '#lib/team.js';
	import ThanksList from '../thanks/ThanksList.svelte';
	import type { Thanks } from '#lib/thanks.js';
	import { reasonInfo } from '#lib/thanks.js';
	import type { OwnPart } from '#lib/recap.js';

	let {
		part,
		earlier = [],
		recentThanks = []
	}: {
		part: OwnPart;
		earlier?: { date: string; jobs: string }[];
		recentThanks?: Thanks[];
	} = $props();
	// The first line only says which jobs: the stub says that, so the list starts after it.
	const more = $derived(part.wentWell.slice(1));
</script>

<div class="dash">
	<div class="s-7 m-12 dash-col">
		<Card title="What went well" sem="state-confirmed" pad="md">
			<!-- The day as a ticket stub: the date, then the jobs in the reader's own words. -->
			<div class="stub">
				<DateTile date={part.date} />
				<p class="served">
					<small>You served</small>
					<strong>{jobWords(part.jobs)}</strong>
				</p>
			</div>
			{#if more.length}
				<ul>
					{#each more as line, i (i)}
						<li><span class="tick"><Icon name="check" size={16} /></span>{line}</li>
					{/each}
				</ul>
			{/if}
		</Card>
	</div>
	{#if part.thanks.length}
		<div class="s-5 m-12 dash-col">
			<Card title="Thanks for you" sem="helped" pad="md">
				<ul>
					{#each part.thanks as t, i (i)}
						<li>
							<span class="tick heart"><Icon name={reasonInfo(t.reason).icon} size={16} /></span>
							<span>
								<strong>{t.label}</strong>
								{#if t.note}<br />{t.note}{/if}
							</span>
						</li>
					{/each}
				</ul>
			</Card>
		</div>
	{/if}
	<div
		class="{part.thanks.length && recentThanks.length
			? 's-7'
			: part.thanks.length
				? 's-12'
				: 's-5'} m-12 dash-col"
	>
		<RecapNext {earlier} />
	</div>
	{#if recentThanks.length}
		<div class="{part.thanks.length ? 's-5' : 's-12'} m-12 dash-col">
			<Card title="Recent thanks" sem="helped" pad="md">
				<ThanksList thanks={recentThanks} />
			</Card>
		</div>
	{/if}
</div>

<style>
	.stub {
		display: flex;
		align-items: center;
		gap: var(--s-4);
		padding: var(--s-3);
		border-radius: var(--r-sm);
		background: var(--sf2);
	}
	.stub + ul {
		margin-top: var(--s-4);
	}
	.served {
		display: grid;
		gap: var(--s-h);
		margin: 0;
		min-width: 0;
	}
	.served small {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.served strong {
		font-size: var(--t-lg);
		line-height: var(--lh-snug);
	}
	ul {
		display: grid;
		gap: var(--s-3);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li {
		display: flex;
		align-items: flex-start;
		gap: var(--s-3);
	}
	.tick {
		display: grid;
		place-items: center;
		flex: none;
		width: 1.75rem;
		height: 1.75rem;
		border-radius: 50%;
		background: color-mix(in srgb, var(--game-sky) 14%, var(--sf));
		color: var(--game-sky);
	}
	.tick.heart {
		background: color-mix(in srgb, var(--game-orchid) 14%, var(--sf));
		color: var(--game-orchid);
	}
</style>
