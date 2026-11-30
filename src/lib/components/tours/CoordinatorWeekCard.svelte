<script lang="ts">
	// "Your first week as a coordinator" on Today: six small jobs, each with its way in. It
	// goes for good once all are done or after "Not now".
	import Card from '../ui/Card.svelte';
	import Button from '../ui/Button.svelte';
	import Icon from '../Icon.svelte';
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
	const count = $derived(WEEK_ITEMS.filter(isDone).length);
	const away = $derived(!!view.seen['week:card'] || view.off || view.live);

	function open(i: WeekItem) {
		if (i.onOpen) void tourStore.mark(`week:${i.id}`, 1, 'finished');
		if (i.tour) tourStore.start(i.tour);
	}
</script>

{#if !away}
	<div class="week {extra}" out:leave>
		<Card
			sem="get-set-up"
			title="Your first week as a coordinator"
			figure="{count} of {WEEK_ITEMS.length}"
		>
			{#snippet action()}
				<Button
					size="sm"
					variant="quiet"
					onclick={() => tourStore.mark('week:card', 1, 'dismissed')}
				>
					Not now
				</Button>
			{/snippet}
			<ol>
				{#each WEEK_ITEMS as i, n (i.id)}
					{@const ok = isDone(i)}
					<li class:ok>
						<span class="mark" aria-hidden="true">
							{#if ok}<Icon name="check" size={16} stroke={3} />{:else}{n + 1}{/if}
						</span>
						<div class="body">
							<p class="t">
								{i.title}{#if ok}<span class="visually-hidden">, done</span>{/if}
							</p>
							<p class="note">{i.note}</p>
							<p class="act">
								{#if ok}
									<span class="done">Done</span>
								{:else}
									<Button size="sm" variant="secondary" href={i.href} onclick={() => open(i)}>
										{i.action}
									</Button>
								{/if}
							</p>
						</div>
					</li>
				{/each}
			</ol>
		</Card>
	</div>
{/if}

<style>
	.week {
		min-width: 0;
	}
	ol {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 18rem), 1fr));
		gap: var(--gutter);
	}
	li {
		display: flex;
		gap: var(--s-3);
		min-width: 0;
		padding: var(--s-3);
		border-radius: var(--r-md);
		background: var(--sf2);
		box-shadow: inset 0 0 0 1px var(--ln);
	}
	.mark {
		flex: none;
		display: grid;
		place-items: center;
		width: 28px;
		height: 28px;
		border-radius: var(--r-pill);
		background: var(--sf);
		color: var(--ink2);
		font-size: var(--t-sm);
		font-weight: 700;
		transition:
			background-color var(--dur-2) var(--ease-out),
			color var(--dur-2) var(--ease-out);
	}
	.ok .mark {
		background: var(--okbg);
		color: var(--ok);
	}
	.body {
		display: flex;
		flex: 1;
		flex-direction: column;
		gap: var(--s-1);
		min-width: 0;
	}
	p {
		margin: 0;
	}
	.t {
		font-weight: 700;
		line-height: 1.3;
	}
	.note {
		color: var(--ink3);
		font-size: var(--t-sm);
		line-height: 1.4;
	}
	.act {
		display: flex;
		align-items: center;
		min-height: var(--btn-h);
		margin-top: auto;
		padding-top: var(--s-1);
	}
	.done {
		color: var(--ok);
		font-size: var(--t-sm);
		font-weight: 700;
	}
	/* Phones: one short row each (number, title, its button); the notes would double the
	   length of Today. */
	@media (max-width: 639.98px) {
		ol {
			gap: var(--s-2);
		}
		li {
			align-items: center;
			padding: var(--s-2) var(--s-3);
		}
		.body {
			flex-direction: row;
			flex-wrap: wrap;
			align-items: center;
			justify-content: space-between;
			gap: var(--s-1) var(--s-2);
		}
		.note {
			display: none;
		}
		.act {
			margin: 0 0 0 auto;
			padding: 0;
		}
	}
</style>
