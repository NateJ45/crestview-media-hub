<script lang="ts">
	// "Your first week": a slim getting-started card on Hub settings, with only the steps this leader
	// can do (coordinator-week.ts). Folded by default at every width: the next step not done as one
	// row (number, title, line, its action), a thin segmented meter and "Show all 6 steps". Open, it
	// is one column of all of them, done ones quiet with a tick and the next one marked by a bar down
	// its left edge. A step with a tour opens the tour's own page first: it points at things there.
	// "Not now" sits beside "Show all", and it goes for good once all are done.
	import Card from '../ui/Card.svelte';
	import Button from '../ui/Button.svelte';
	import SegMeter from '../ui/SegMeter.svelte';
	import Icon from '../Icon.svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { leave } from '#lib/motion.js';
	import { WEEK_ITEMS, type WeekItem } from '#lib/coordinator-week.js';
	import { tourStore } from '#lib/tours/store.svelte.js';
	import type { TourState } from '#lib/tours/types.js';
	import type { CoordinatorWeek } from '#lib/server/coordinator-week.js';

	let { week, class: extra = '' }: { week: CoordinatorWeek; class?: string } = $props();

	const view = $derived(
		tourStore.view(
			(page.data.tours as TourState | undefined) ?? { off: false, seen: {}, live: false }
		)
	);
	const isDone = (i: WeekItem) =>
		week.done.includes(i.id) ||
		!!view.seen[`week:${i.id}`]?.outcomes.includes('finished') ||
		(i.id === 'tour' && !!view.seen['tour:welcome-admin']?.outcomes.includes('finished'));
	const items = $derived(WEEK_ITEMS.filter((i) => week.items.includes(i.id)));
	const count = $derived(items.filter(isDone).length);
	const away = $derived(!!view.seen['week:card'] || view.off || view.live);
	const next = $derived(items.find((i) => !isDone(i)));

	let open = $state(false);

	async function go(e: MouseEvent, i: WeekItem) {
		// In a new tab the page opens there, and nothing has happened here.
		if (e.ctrlKey || e.metaKey || e.shiftKey) return;
		if (i.tour && i.href) {
			e.preventDefault();
			await goto(i.href);
		}
		if (i.onOpen) void tourStore.mark(`week:${i.id}`, 1, 'finished');
		if (i.tour) tourStore.start(i.tour);
	}
	const notNow = () => tourStore.mark('week:card', 1, 'dismissed');
</script>

{#snippet row(i: WeekItem, n: number)}
	{@const ok = isDone(i)}
	<li class:ok class:current={i === next}>
		<span class="mark" aria-hidden="true">
			{#if ok}<Icon name="check" size={16} stroke={3} />{:else}{n + 1}{/if}
		</span>
		<div class="body">
			<p class="t">
				{i.title}{#if ok}<span class="visually-hidden">, done</span>{/if}
			</p>
			<p class="note">{i.note}</p>
		</div>
		<span class="act">
			{#if ok}
				<span class="done">Done</span>
			{:else}
				<Button
					size="sm"
					variant="secondary"
					href={i.href}
					onclick={(e: MouseEvent) => void go(e, i)}
				>
					{i.action}
				</Button>
			{/if}
		</span>
	</li>
{/snippet}

{#if !away}
	<div class="week {extra}" out:leave>
		<Card sem="get-set-up" title="Your first week" figure="{count} of {items.length}" pad="flush">
			<div class="wk-body">
				{#if open}
					<ol id="week-steps">
						{#each items as i, n (i.id)}
							{@render row(i, n)}
						{/each}
					</ol>
				{:else if next}
					<ol id="week-steps">
						{@render row(next, items.indexOf(next))}
					</ol>
				{/if}
				<SegMeter value={count} max={items.length} label="First week" unit="done" thin hideLabel />
				<div class="fold">
					<Button
						size="sm"
						variant="quiet"
						aria-expanded={open}
						aria-controls="week-steps"
						onclick={() => (open = !open)}
					>
						{open ? 'Hide steps' : `Show all ${items.length} steps`}
					</Button>
					<Button size="sm" variant="quiet" onclick={notNow}>Not now</Button>
				</div>
			</div>
		</Card>
	</div>
{/if}

<style>
	.week {
		min-width: 0;
	}
	.wk-body {
		display: flex;
		flex-direction: column;
		gap: var(--s-3);
		padding: var(--s-3) var(--s-4) var(--s-3);
	}
	/* Show all on the left, Not now on the right: the header keeps only the title and count, so
	   it never truncates in the narrow column. */
	.fold {
		display: flex;
		justify-content: space-between;
		gap: var(--s-2);
		margin-inline: calc(var(--s-2) * -1);
	}
	ol {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	/* The action drops under the words when the column is narrow. */
	li {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-3);
		min-width: 0;
		min-height: 56px;
		padding: var(--s-2) var(--s-2) var(--s-2) var(--s-3);
		border-bottom: 1px solid var(--ln);
	}
	li:last-child {
		border-bottom: 0;
	}
	/* The next job: a 4px bar down the left edge, drawn inset so rows do not shift. */
	li.current {
		box-shadow: inset 4px 0 0 var(--sky);
	}
	.mark {
		flex: none;
		display: grid;
		place-items: center;
		width: 28px;
		height: 28px;
		border-radius: var(--r-pill);
		box-shadow: var(--ring-2);
		color: var(--ink2);
		font-size: var(--t-sm);
		font-weight: var(--w-bold);
		transition:
			background-color var(--dur-2) var(--ease-out),
			color var(--dur-2) var(--ease-out);
	}
	.ok .mark {
		background: var(--ok);
		box-shadow: none;
		color: var(--sf);
	}
	.body {
		flex: 1 1 12rem;
		min-width: 0;
	}
	p {
		margin: 0;
	}
	.t {
		font-weight: var(--w-semi);
		line-height: var(--lh-snug);
	}
	.ok .t {
		color: var(--ink2);
		font-weight: var(--w-medium);
	}
	.note {
		color: var(--ink3);
		font-size: var(--t-sm);
		line-height: var(--lh-body);
	}
	.act {
		flex: none;
		display: flex;
		align-items: center;
	}
	.done {
		color: var(--ink2);
		font-size: var(--t-sm);
		font-weight: var(--w-bold);
	}
</style>
