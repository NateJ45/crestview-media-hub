<script lang="ts">
	// "Get set up" on My Sundays: a few first steps with a ring for progress (the Monarch
	// getting-started card, DESIGN.md "References"). Each step has its own control; a done step
	// folds to its title and a tick. Remembered in D1 per person (first_run), never on the
	// device. "Not now" puts the card away; it also goes once every step is done.
	import { onMount, untrack } from 'svelte';
	import Icon from '../Icon.svelte';
	import ThemeChoice from '../ThemeChoice.svelte';
	import TextSizeChoice from '../TextSizeChoice.svelte';
	import { Button, Card, SegMeter } from '../ui/index.js';
	import CalendarSubscribe from './CalendarSubscribe.svelte';
	import InstallSteps from '../pwa/InstallSteps.svelte';
	import { postAction } from '#lib/forms/enhance.js';
	import { toast } from '#lib/toast.svelte.js';
	import { firstRunSteps, type FirstRunState, type FirstRunStep } from '#lib/first-run.js';
	import { tourStore } from '#lib/tours/store.svelte.js';
	import type { FeedLinks } from '#lib/server/calendar-feed.js';

	let {
		state: initial,
		calendar,
		inline = false
	}: {
		state: FirstRunState;
		calendar: FeedLinks | null;
		/** Inside the Welcome card: the steps are tiles of its grid, with no card or ring of their own. */
		inline?: boolean;
	} = $props();

	// Inside the welcome panel the tour is its own first tile, so it is not listed twice.
	const steps = $derived(firstRunSteps(!!calendar).filter((s) => !inline || s.id !== 'tour'));
	// svelte-ignore state_referenced_locally
	let done = $state<FirstRunStep[]>([...initial.done]);
	// What the server ticks while the page is open (finishing the welcome tour).
	$effect(() => {
		const fresh = initial.done.filter((s) => !untrack(() => done).includes(s));
		if (fresh.length) done = [...untrack(() => done), ...fresh];
	});
	let away = $state(false);
	const count = $derived(steps.filter((s) => done.includes(s.id)).length);
	// Folded as soon as one step is done, and always on a phone until asked: the card is then one
	// header row with its count, and "Show steps" opens the list.
	// svelte-ignore state_referenced_locally
	let open = $state(
		count === 0 &&
			(typeof matchMedia === 'undefined' || !matchMedia('(max-width: 719.98px)').matches)
	);
	const all = $derived(count === steps.length);

	async function mark(step: FirstRunStep) {
		if (done.includes(step)) return;
		done = [...done, step];
		try {
			await postAction('/my/get-set-up?/step', { step });
		} catch (e) {
			done = done.filter((d) => d !== step);
			toast.show({ message: (e as Error).message, tone: 'error' });
		}
	}

	async function notNow() {
		away = true;
		try {
			await postAction('/my/get-set-up?/dismiss', {});
			toast.show({ message: 'Put away. Your calendar and settings are in More.', tone: 'ok' });
		} catch (e) {
			away = false;
			toast.show({ message: (e as Error).message, tone: 'error' });
		}
	}

	// Opened from the home screen already: that step is done.
	onMount(() => {
		if (matchMedia('(display-mode: standalone)').matches) void mark('home-screen');
	});
</script>

{#snippet list()}
	<ol class="steps" class:inline>
		{#each steps as s, i (s.id)}
			{@const ok = done.includes(s.id)}
			<li class:ok>
				<span class="mark" aria-hidden="true">
					{#if ok}<Icon name="check" size={16} stroke={3} />{:else}{i + 1}{/if}
				</span>
				<div class="body">
					<p class="t">
						{s.title}{#if ok}<span class="visually-hidden">, done</span>{/if}
					</p>
					{#if !ok}
						{#if s.id === 'tour'}
							<p class="how">Thirty seconds: where everything is.</p>
							<p>
								<Button
									size="sm"
									variant="secondary"
									icon="play"
									onclick={() => tourStore.start('welcome-team')}
								>
									Start the tour
								</Button>
							</p>
						{:else if s.id === 'profile'}
							<p class="how">A picture and a line about you, so new people know who is who.</p>
							<p>
								<Button size="sm" variant="secondary" icon="user" href="/my/details#profile">
									Set up my profile
								</Button>
							</p>
						{:else if s.id === 'calendar' && calendar}
							<CalendarSubscribe links={calendar} onused={() => mark('calendar')} />
						{:else if s.id === 'appearance'}
							<div class="choices">
								<ThemeChoice compact />
								<TextSizeChoice compact />
							</div>
							<p>
								<Button size="sm" variant="secondary" onclick={() => mark('appearance')}>
									That suits me
								</Button>
							</p>
						{:else if s.id === 'learn'}
							<form method="POST" action="/my/get-set-up?/step">
								<input type="hidden" name="step" value="learn" />
								<input type="hidden" name="next" value="/my/learn" />
								<Button type="submit" size="sm" variant="secondary" icon="route">
									Open my learning path
								</Button>
							</form>
						{:else if s.id === 'home-screen'}
							<InstallSteps compact oninstalled={() => mark('home-screen')} />
							<p>
								<Button size="sm" variant="secondary" onclick={() => mark('home-screen')}>
									I've added it
								</Button>
							</p>
						{/if}
					{/if}
				</div>
			</li>
		{/each}
	</ol>
{/snippet}

{#if !away && !all}
	{#if inline}
		{@render list()}
	{:else}
		<Card sem="get-set-up" title="Get set up" figure="{count} of {steps.length}" pad="flush">
			{#snippet action()}
				<span class="wide">
					<Button size="sm" variant="quiet" onclick={notNow}>Not now</Button>
				</span>
				<Button
					size="sm"
					variant="quiet"
					aria-expanded={open}
					aria-controls="fr-body"
					onclick={() => (open = !open)}
				>
					{open ? 'Hide steps' : 'Show steps'}
				</Button>
			{/snippet}
			<div class="fr-body" class:open id="fr-body">
				<div class="fr">
					<div class="meter">
						<SegMeter value={count} max={steps.length} label="Steps done" unit="done" thin />
					</div>
					{@render list()}
				</div>
				<p class="narrow away">
					<Button size="sm" variant="quiet" onclick={notNow}>Not now</Button>
				</p>
			</div>
		</Card>
	{/if}
{/if}

<style>
	.fr-body {
		padding: var(--s-5);
	}
	.narrow {
		display: none;
	}
	.away {
		margin: var(--s-3) 0 0;
	}
	.fr-body:not(.open) {
		display: none;
	}
	@media (max-width: 719.98px) {
		.wide {
			display: none;
		}
		.narrow {
			display: contents;
		}
		.away {
			display: block;
		}
	}
	.fr {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-4) var(--s-5);
		align-items: flex-start;
	}
	.meter {
		flex: 1 1 100%;
		min-width: 0;
	}
	/* Inline: each step is a tile of the Welcome card's grid (the list itself steps aside). */
	.steps.inline {
		display: contents;
	}
	.steps.inline li {
		padding: var(--s-4);
		border-radius: var(--r-md);
		background: var(--sf2);
		box-shadow: inset 0 0 0 1px var(--ln);
	}
	.steps {
		flex: 1 1 260px;
		min-width: 0;
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: var(--s-4);
	}
	/* Wide: the steps sit in two columns, so the card is half as tall. */
	@media (min-width: 1024px) {
		.steps:not(.inline) {
			display: grid;
			grid-template-columns: repeat(2, minmax(0, 1fr));
			gap: var(--s-4) var(--s-6);
			align-items: start;
		}
	}
	.steps li {
		display: flex;
		gap: var(--s-3);
		align-items: flex-start;
	}
	.mark {
		flex: none;
		display: grid;
		place-items: center;
		width: 28px;
		height: 28px;
		border-radius: 50%;
		box-shadow: inset 0 0 0 2px var(--ln);
		color: var(--ink2);
		font-size: var(--t-sm);
		font-weight: 700;
	}
	.ok .mark {
		background: var(--ok);
		box-shadow: none;
		color: var(--sf);
	}
	.body {
		flex: 1;
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: var(--s-2);
	}
	.body p {
		margin: 0;
	}
	.t {
		font-weight: 600;
		line-height: 28px;
	}
	.ok .t {
		color: var(--ink2);
		font-weight: 500;
	}
	.choices {
		display: flex;
		flex-direction: column;
		gap: var(--s-2);
	}
	.how {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
</style>
