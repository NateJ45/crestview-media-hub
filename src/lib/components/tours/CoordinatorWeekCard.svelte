<script lang="ts">
	// "Your first week as a coordinator" on Today: six small jobs, each with its way in. One card
	// with a segmented meter and a row per job (number, title, one action), folded to its header
	// once one job is done and always on a phone until asked (the same fold as team/FirstRunCard).
	// It goes for good once all are done or after "Not now".
	import Card from '../ui/Card.svelte';
	import Button from '../ui/Button.svelte';
	import SegMeter from '../ui/SegMeter.svelte';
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

	// Open for a first visit on a wide screen; folded once a job is done and on a phone.
	// svelte-ignore state_referenced_locally
	let open = $state(
		count === 0 &&
			(typeof matchMedia === 'undefined' || !matchMedia('(max-width: 719.98px)').matches)
	);

	function go(i: WeekItem) {
		if (i.onOpen) void tourStore.mark(`week:${i.id}`, 1, 'finished');
		if (i.tour) tourStore.start(i.tour);
	}
	const notNow = () => tourStore.mark('week:card', 1, 'dismissed');
</script>

{#if !away}
	<div class="week {extra}" out:leave>
		<Card
			sem="get-set-up"
			title="Your first week"
			figure="{count} of {WEEK_ITEMS.length}"
			pad="flush"
		>
			{#snippet action()}
				<span class="wide">
					<Button size="sm" variant="quiet" onclick={notNow}>Not now</Button>
				</span>
				<Button
					size="sm"
					variant="quiet"
					aria-expanded={open}
					aria-controls="week-body"
					onclick={() => (open = !open)}
				>
					{open ? 'Hide steps' : 'Show steps'}
				</Button>
			{/snippet}
			<div class="wk-body" class:open id="week-body">
				<SegMeter
					value={count}
					max={WEEK_ITEMS.length}
					label="First week"
					unit="done"
					thin
					hideLabel
				/>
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
							</div>
							<span class="act">
								{#if ok}
									<span class="done">Done</span>
								{:else}
									<Button size="sm" variant="secondary" href={i.href} onclick={() => go(i)}>
										{i.action}
									</Button>
								{/if}
							</span>
						</li>
					{/each}
				</ol>
				<p class="narrow">
					<Button size="sm" variant="quiet" onclick={notNow}>Not now</Button>
				</p>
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
		padding: var(--s-4) var(--s-5) var(--s-3);
	}
	.wk-body:not(.open) {
		display: none;
	}
	.narrow {
		display: none;
		margin: 0;
	}
	ol {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		column-gap: var(--s-6);
	}
	li {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		min-width: 0;
		min-height: 56px;
		padding: var(--s-2) 0;
		border-bottom: 1px solid var(--ln);
	}
	.mark {
		flex: none;
		display: grid;
		place-items: center;
		width: 28px;
		height: 28px;
		border-radius: var(--r-pill);
		box-shadow: inset 0 0 0 2px var(--ln);
		color: var(--ink2);
		font-size: var(--t-sm);
		font-weight: 700;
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
		flex: 1;
		min-width: 0;
	}
	p {
		margin: 0;
	}
	.t {
		font-weight: 650;
		line-height: 1.3;
	}
	.ok .t {
		color: var(--ink2);
		font-weight: 500;
	}
	.note {
		color: var(--ink3);
		font-size: var(--t-sm);
		line-height: 1.4;
	}
	.act {
		flex: none;
		display: flex;
		align-items: center;
	}
	.done {
		color: var(--ink2);
		font-size: var(--t-sm);
		font-weight: 700;
	}
	/* Wide: two columns of rows, so the open card is half as tall. */
	@media (min-width: 1024px) {
		ol {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}
	/* Phones: a short row each (number, title, its button); the notes would double the length of
	   Today, and "Not now" moves down into the body beside the fold. */
	@media (max-width: 719.98px) {
		.wide {
			display: none;
		}
		.narrow {
			display: block;
		}
		.note {
			display: none;
		}
		.wk-body {
			padding: var(--s-3) var(--s-4);
		}
	}
</style>
