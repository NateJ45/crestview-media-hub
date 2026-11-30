<script lang="ts">
	// What My Sundays leads with while someone is new (newcomer.ts): their first Sunday and the
	// pack, their coordinator, the first steps of the job they were curious about, and Get set up
	// (passed in as `setup`). Cards stretch to fill the row. "Hide this" is remembered in D1,
	// with Undo. The pictures come from the shared Avatar. docs/DESIGN.md "Welcome panel".
	import type { Snippet } from 'svelte';
	import Icon from '../Icon.svelte';
	import { page } from '$app/state';
	import { tourStore } from '#lib/tours/store.svelte.js';
	import type { TourState } from '#lib/tours/types.js';
	import { Avatar, Badge, Button, Card, IconTile, JobCell } from '../ui/index.js';
	import { postAction } from '#lib/forms/enhance.js';
	import { rise } from '#lib/motion.js';
	import { longDate } from '#lib/team.js';
	import { toast } from '#lib/toast.svelte.js';
	import type { NewcomerView } from '#lib/server/newcomer.js';

	let {
		name,
		welcome,
		plan,
		setup
	}: {
		name: string;
		welcome: NonNullable<NewcomerView['welcome']>;
		plan: NewcomerView['plan'];
		setup?: Snippet;
	} = $props();

	type Tone = 'sound' | 'pp' | 'stream' | 'cam' | 'photo' | 'video';
	let busy = $state(false);

	const toured = $derived.by(() => {
		const server = page.data.tours as TourState | undefined;
		return (
			!!server && !!tourStore.view(server).seen['tour:welcome-team']?.outcomes.includes('finished')
		);
	});

	async function hide() {
		busy = true;
		try {
			await postAction('/my/first-sunday?/hide', {});
			toast.show({
				message: plan ? 'Welcome hidden. Your day still shows here.' : 'Welcome hidden.',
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
	<Card sem="get-set-up" title="Getting started" label="Getting started">
		{#snippet action()}
			<Button variant="quiet" size="sm" icon="close" onclick={hide} {busy}>Hide this</Button>
		{/snippet}
		<p class="lede">
			Everything for your first Sunday. You will be watching, with someone beside you.
		</p>
		<div class="tiles">
			<section class="tile" aria-labelledby="wp-tour">
				<h3 id="wp-tour">
					<IconTile sem="get-set-up" size="sm" />Take the tour
					{#if toured}<span class="fig"><Badge tone="ok">Done</Badge></span>{/if}
				</h3>
				<p>Thirty seconds to see where your Sundays, the booth page and the lessons are.</p>
				<div class="foot">
					<Button
						full
						variant="secondary"
						icon="play"
						onclick={() => tourStore.start('welcome-team')}
					>
						{toured ? 'Take it again' : 'Start the tour'}
					</Button>
				</div>
			</section>

			<section class="tile" aria-labelledby="wp-sunday">
				<h3 id="wp-sunday"><IconTile sem="first-sunday" size="sm" />Your first Sunday</h3>
				{#if plan}
					<p class="date"><Icon name="calendar" size={20} />{longDate(plan.date)}</p>
					{#if plan.buddy}
						<div class="who">
							<Avatar name={plan.buddy} size={40} />
							<p>You'll be with <strong>{plan.buddy}</strong> on {plan.jobLabel}.</p>
						</div>
					{:else}
						<p>
							You'll be watching <strong>{plan.jobLabel}</strong>. A coordinator is picking who you
							sit with.
						</p>
					{/if}
				{:else}
					<p class="date"><Icon name="clock" size={20} />Day to be picked</p>
					<p>A coordinator will agree a day with you. Nothing to do yet.</p>
				{/if}
				<p class="muted">
					{#if welcome.coordinators.length}
						{welcome.coordinators.length === 1 ? 'Your coordinator' : 'Your coordinators'}:
						{welcome.coordinators.join(', ')}. Ask anything, however small.
					{:else}
						Ask whoever invited you, however small the question.
					{/if}
				</p>
				<div class="foot">
					<Button full href="/my/first-sunday" iconEnd="arrow-right">
						Read the First Sunday pack
					</Button>
				</div>
			</section>

			{#each welcome.jobs as j (j.job)}
				<section
					class="tile"
					aria-labelledby="wp-{j.job}"
					style:--jobc={'var(--' + j.tone + 'solid)'}
				>
					<h3 id="wp-{j.job}">
						<IconTile sem="path" size="sm" />Where to start
						<span class="fig">{j.done} of {j.total}</span>
					</h3>
					<JobCell job={j.tone as Tone} name={j.label} />
					<ol class="steps">
						{#each j.steps as s (s.id)}
							<li class:done={s.done}>
								<span class="mark" aria-hidden="true">
									<Icon name={s.done ? 'check' : 'route'} size={16} stroke={2.4} />
								</span>
								<span class="t">{s.title}<small>{s.kind}</small></span>
								<Badge tone={s.done ? 'ok' : 'neutral'}>{s.done ? 'Done' : 'To do'}</Badge>
							</li>
						{/each}
					</ol>
					<div class="foot">
						<Button variant="secondary" full href="/my/learn/paths?job={j.job}">
							Open the {j.label} path
						</Button>
					</div>
				</section>
			{:else}
				<section class="tile" aria-labelledby="wp-start">
					<h3 id="wp-start"><IconTile sem="path" size="sm" />Where to start</h3>
					<p>Not sure which job yet? That is normal. Watch first, then pick one that looks fun.</p>
					<div class="foot">
						<Button variant="secondary" full href="/my/learn/paths">See the job paths</Button>
					</div>
				</section>
			{/each}

			{#if setup}{@render setup()}{/if}
		</div>
	</Card>
</div>

<style>
	.welcome {
		min-width: 0;
	}
	.lede {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	/* One onboarding card: equal-height tiles that fill the row (your day, where to start, then
		the Get set up steps), each with its button at the foot. */
	.tiles {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 17rem), 1fr));
		gap: var(--gutter);
		align-items: stretch;
	}
	.tile {
		display: flex;
		flex-direction: column;
		gap: var(--s-3);
		min-width: 0;
		padding: var(--s-4);
		border-radius: var(--r-md);
		background: var(--sf2);
		box-shadow: inset 0 0 0 1px var(--ln);
	}
	h3 {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		font-size: var(--t-md);
		font-weight: 700;
	}
	.fig {
		margin-left: auto;
		color: var(--ink3);
		font-size: var(--t-sm);
		font-weight: 500;
		font-variant-numeric: tabular-nums;
	}
	.date {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		font-size: var(--t-lg);
		font-weight: 700;
	}
	.who {
		display: flex;
		align-items: center;
		gap: var(--s-3);
	}
	.foot {
		margin-top: auto;
		padding-top: var(--s-2);
	}
	.steps {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: var(--s-2);
	}
	.steps li {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr) auto;
		align-items: center;
		gap: var(--s-3);
		min-height: 44px;
	}
	.mark {
		display: grid;
		place-items: center;
		width: 28px;
		height: 28px;
		border-radius: var(--r-pill);
		background: var(--sf);
		color: var(--ink2);
		transition:
			background var(--dur-2) var(--ease-out),
			color var(--dur-2) var(--ease-out);
	}
	.done .mark {
		background: var(--okbg);
		color: var(--ok);
	}
	.t {
		display: grid;
		line-height: 1.3;
	}
	small {
		color: var(--ink3);
		font-size: var(--t-sm);
	}
</style>
