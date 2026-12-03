<script lang="ts">
	// "Getting started" while someone is new (newcomer.ts): ONE short card of four steps with a
	// percent and a close button, under the hero (their next Sunday and "I'll be there"), never
	// above it. Each step is a whole row you can tap: the tour, your profile, the First Sunday
	// pack and the first path. The rows look like Get set up's: an empty ring to do (a ticked
	// circle when done), the title, a small grey time, a chevron. The rest of "Get set up" (calendar, look, phone) lives in
	// Settings and the Get set up card that follows once this is hidden. "Hide this" is
	// remembered in D1, with Undo. docs/DESIGN.md "Welcome panel".
	import Icon from '../Icon.svelte';
	import { page } from '$app/state';
	import { tourStore } from '#lib/tours/store.svelte.js';
	import type { TourState } from '#lib/tours/types.js';
	import { Button, Card, IconButton, SegMeter } from '../ui/index.js';
	import { postAction } from '#lib/forms/enhance.js';
	import { rise } from '#lib/motion.js';
	import { shortDate } from '#lib/team.js';
	import { toast } from '#lib/toast.svelte.js';
	import type { FirstRunState } from '#lib/first-run.js';
	import type { NewcomerView } from '#lib/server/newcomer.js';

	let {
		welcome,
		plan,
		firstRun
	}: {
		welcome: NonNullable<NewcomerView['welcome']>;
		plan: NewcomerView['plan'];
		firstRun: FirstRunState;
	} = $props();

	let busy = $state(false);

	const toured = $derived.by(() => {
		const server = page.data.tours as TourState | undefined;
		return (
			firstRun.done.includes('tour') ||
			(!!server &&
				!!tourStore.view(server).seen['tour:welcome-team']?.outcomes.includes('finished'))
		);
	});

	const job = $derived(welcome.jobs[0] ?? null);
	const pathHref = $derived(job ? `/my/learn/paths?job=${job.job}` : '/my/learn/paths');

	// The four steps, in the order a first week goes.
	const steps = $derived([
		{
			id: 'tour',
			title: 'Take the 30-second tour',
			meta: 'Where your Sundays, the booth page and the lessons are.',
			done: toured,
			time: '1 min',
			kind: 'tour' as const
		},
		{
			id: 'profile',
			title: 'Add a picture and a line about you',
			meta: 'So the team knows who is who.',
			done: firstRun.done.includes('profile'),
			time: '2 min',
			kind: 'link' as const,
			href: '/my/details#profile'
		},
		{
			id: 'pack',
			title: 'Read the First Sunday pack',
			meta: plan
				? `Your day is ${shortDate(plan.date)}${plan.buddy ? ` with ${plan.buddy}` : ''}.`
				: 'What the morning is like, and who to ask.',
			done: firstRun.done.includes('pack'),
			time: '3 min',
			kind: 'post' as const,
			next: '/my/first-sunday'
		},
		{
			id: 'learn',
			title: job ? `Open the ${job.label} path` : 'Pick a job path',
			meta: job
				? `${job.done} of ${job.total} steps done.`
				: 'Watch first, then pick one that looks fun.',
			done: firstRun.done.includes('learn'),
			time: '1 min',
			kind: 'post' as const,
			next: pathHref
		}
	]);
	const count = $derived(steps.filter((s) => s.done).length);
	const pct = $derived(Math.round((count / steps.length) * 100));
	// All four rows while nothing is done; once one step is, only the next step shows and
	// "Show all" opens the rest. The count and the meter stay in view either way.
	// svelte-ignore state_referenced_locally
	let all = $state(count === 0);
	const shown = $derived(all ? steps : steps.filter((s) => !s.done).slice(0, 1));

	async function hide() {
		busy = true;
		try {
			await postAction('/my/first-sunday?/hide', {});
			toast.show({
				message: plan ? 'Hidden. Your day still shows here.' : 'Hidden.',
				tone: 'ok',
				undo: async () => {
					await postAction('/my/first-sunday?/show', {});
				}
			});
		} catch (e) {
			toast.show({ message: (e as Error).message, tone: 'error' });
		} finally {
			busy = false;
		}
	}
</script>

<div class="welcome" in:rise out:rise={{ duration: 160 }}>
	<Card
		sem="get-set-up"
		tour="first-run"
		title="Getting started"
		label="Getting started"
		figure="{pct}%"
		figureTone={pct === 100 ? 'ok' : 'default'}
	>
		{#snippet action()}
			<IconButton icon="close" label="Hide Getting started" onclick={hide} disabled={busy} />
		{/snippet}
		<div class="wbar">
			<SegMeter value={count} max={steps.length} label="Steps done" unit="steps" thin />
		</div>
		<ol class="steps">
			{#each shown as s (s.id)}
				<li class:done={s.done}>
					{#if s.kind === 'post'}
						<form method="POST" action="/my/get-set-up?/step">
							<input type="hidden" name="step" value={s.id} />
							<input type="hidden" name="next" value={s.next} />
							<button type="submit" class="row">
								{@render body(s)}
							</button>
						</form>
					{:else if s.kind === 'link'}
						<a class="row" href={s.href}>{@render body(s)}</a>
					{:else}
						<button type="button" class="row" onclick={() => tourStore.start('welcome-team')}>
							{@render body(s)}
						</button>
					{/if}
				</li>
			{/each}
		</ol>
		{#if count > 0 && count < steps.length}
			<p class="more">
				<Button size="sm" variant="quiet" aria-expanded={all} onclick={() => (all = !all)}>
					{all ? 'Show only the next step' : `Show all ${steps.length} steps`}
				</Button>
			</p>
		{/if}
		<p class="ask">
			{#if welcome.coordinators.length}
				Questions? Ask {welcome.coordinators.join(' or ')}. Nothing is too small.
			{:else}
				Ask whoever invited you, however small the question.
			{/if}
		</p>
	</Card>
</div>

{#snippet body(s: (typeof steps)[number])}
	<span class="mark" aria-hidden="true">
		{#if s.done}<Icon name="check" size={16} stroke={3} />{/if}
	</span>
	<span class="t">
		<strong>
			{s.title}{#if s.done}<span class="visually-hidden">, done</span>{/if}
		</strong>
		<small>{s.meta}</small>
	</span>
	{#if !s.done}<span class="tm">{s.time}</span>{/if}
	<span class="go" aria-hidden="true"><Icon name="chevron" size={18} /></span>
{/snippet}

<style>
	/* The percent is in the header; on a phone the bar is dropped to save 60px. */
	@media (max-width: 719.98px) {
		.wbar {
			display: none;
		}
	}
	.welcome {
		min-width: 0;
	}
	.steps {
		list-style: none;
		margin: var(--s-3) 0 0;
		padding: 0;
	}
	.steps li + li {
		border-top: 1px solid var(--ln);
	}
	form {
		margin: 0;
	}
	.row {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr) auto auto;
		align-items: center;
		gap: var(--s-3);
		width: 100%;
		min-height: 56px;
		padding: var(--s-2) 0;
		border: 0;
		background: none;
		color: var(--ink);
		font: inherit;
		text-align: left;
		text-decoration: none;
		cursor: pointer;
	}
	.row:hover .t strong {
		text-decoration: underline;
	}
	.mark {
		display: grid;
		place-items: center;
		width: 24px;
		height: 24px;
		border-radius: var(--r-pill);
		box-shadow: var(--ring-2);
		transition:
			background var(--dur-2) var(--ease-out),
			color var(--dur-2) var(--ease-out);
	}
	.done .mark {
		background: var(--ok);
		box-shadow: none;
		color: var(--sf);
	}
	.t {
		display: grid;
		gap: var(--s-h);
		line-height: var(--lh-snug);
	}
	.done .t strong {
		color: var(--ink2);
		font-weight: var(--w-medium);
	}
	small {
		color: var(--ink3);
		font-size: var(--t-sm);
	}
	.go {
		grid-column: 4;
		color: var(--ink3);
	}
	.tm {
		color: var(--ink3);
		font-size: var(--t-sm);
		white-space: nowrap;
	}
	.more {
		margin: var(--s-1) 0 0;
	}
	.ask {
		margin: var(--s-3) 0 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	@media (prefers-reduced-motion: reduce) {
		.mark {
			transition: none;
		}
	}
</style>
