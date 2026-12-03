<script lang="ts">
	// "You" on a phone's My Sundays: your year, your level and your path as ONE compact card
	// (about 250px instead of three cards of 900px). Two numbers, the level, the next step, one
	// link each; the chart by month lives on the Academy's Progress page. Your own numbers only,
	// never red. From 720px My Sundays draws the three full cards instead (YourYear, LevelChip,
	// PathCard), so this one is for narrow screens.
	import Icon from '#lib/components/Icon.svelte';
	import { Card } from '#lib/components/ui/index.js';
	import LevelMark from '#lib/components/game/LevelMark.svelte';
	import { stepsLeftWords } from '#lib/page-aside.js';
	import type { MyYearCard, NextStep } from '#lib/server/my-dashboard.js';

	let {
		year,
		xp = null,
		step = null
	}: {
		year: MyYearCard;
		xp?: { level: number; title: string; xp: number } | null;
		step?: NextStep | null;
	} = $props();

	const allSundays = $derived(
		year.days.every(
			(d) =>
				(d.state !== 'served' && d.state !== 'ahead') ||
				new Date(`${d.date.slice(0, 10)}T12:00:00Z`).getUTCDay() === 0
		)
	);
	const unit = (n: number) =>
		allSundays ? (n === 1 ? 'Sunday' : 'Sundays') : n === 1 ? 'service' : 'services';
</script>

<Card sem="year" title="You" figure={String(year.year)} pad="flush" class="you-card">
	<ul class="rows">
		<li>
			<a class="row nums" href="/my/learn/progress#year">
				<span class="n">
					<strong>{year.served}</strong><small>{unit(year.served)} served</small>
				</span>
				<span class="n"><strong>{year.ahead}</strong><small>{unit(year.ahead)} ahead</small></span>
				<span class="go"><Icon name="chevron" size={18} /></span>
				<span class="visually-hidden">See your year by month</span>
			</a>
		</li>
		{#if xp}
			<li>
				<a class="row" href="/my/learn/progress">
					<LevelMark level={xp.level} size={32} />
					<span class="t">
						<strong>Level {xp.level}, {xp.title}</strong><small>{xp.xp} XP</small>
					</span>
					<span class="go"><Icon name="chevron" size={18} /></span>
				</a>
			</li>
		{/if}
		{#if step}
			<li>
				<a class="row" href="/my/learn/paths?job={step.job}">
					<span class="dot" style:background="var(--{step.tone}solid)" aria-hidden="true"></span>
					<span class="t">
						<strong>
							{step.label} path, {stepsLeftWords(step.total - step.done).toLowerCase()}
						</strong>
						<small>Next: {step.title}</small>
					</span>
					<span class="go"><Icon name="chevron" size={18} /></span>
				</a>
			</li>
		{/if}
	</ul>
</Card>

<style>
	.rows {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	li + li {
		border-top: 1px solid var(--ln);
	}
	.row {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		min-height: 56px;
		padding: var(--s-2) var(--card-pad);
		color: var(--ink);
		text-decoration: none;
	}
	.row:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: -3px;
	}
	.nums {
		gap: var(--s-6);
	}
	.n {
		display: flex;
		flex-direction: column;
		line-height: var(--lh-tight);
		font-variant-numeric: tabular-nums;
	}
	.n strong {
		font-size: var(--t-xl);
		font-weight: var(--w-bold);
	}
	small {
		color: var(--ink3);
		font-size: var(--t-sm);
	}
	.t {
		display: flex;
		flex-direction: column;
		min-width: 0;
		flex: 1;
		line-height: var(--lh-head);
	}
	.t strong,
	.t small {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.dot {
		flex: none;
		width: 5px;
		align-self: stretch;
		margin-block: var(--s-1);
		border-radius: var(--r-hair);
	}
	.go {
		display: flex;
		margin-inline-start: auto;
		color: var(--ink3);
	}
</style>
