<script lang="ts">
	// What My Sundays leads with while someone is new (newcomer.ts): their first Sunday and the
	// pack, their coordinator, the first steps of the job they were curious about, and Get set up
	// (passed in as `setup`). Cards stretch to fill the row. "Hide this" is remembered in D1,
	// with Undo. The pictures come from the shared Avatar. docs/DESIGN.md "Welcome panel".
	import type { Snippet } from 'svelte';
	import Icon from '../Icon.svelte';
	import { Avatar, Badge, Button, Card, JobCell } from '../ui/index.js';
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

<section class="welcome" aria-labelledby="welcome-h" in:rise out:rise={{ duration: 160 }}>
	<header class="head">
		<div>
			<h2 id="welcome-h">Welcome, {name}</h2>
			<p>Everything for your first Sunday. You will be watching, with someone beside you.</p>
		</div>
		<Button variant="quiet" size="sm" icon="close" onclick={hide} {busy}>Hide this</Button>
	</header>

	<div class="cols">
		<div class="cards">
			<Card tone="sky" title="Your first Sunday">
				{#if plan}
					<p class="date"><Icon name="calendar" size={22} />{longDate(plan.date)}</p>
					{#if plan.buddy}
						<div class="who">
							<Avatar name={plan.buddy} size={56} />
							<p>You'll be with <strong>{plan.buddy}</strong> on {plan.jobLabel}.</p>
						</div>
					{:else}
						<p>
							You'll be watching <strong>{plan.jobLabel}</strong>. A coordinator is picking who you
							sit with.
						</p>
					{/if}
				{:else}
					<p class="date"><Icon name="clock" size={22} />Day to be picked</p>
					<p>A coordinator will agree a day with you. Nothing to do yet.</p>
				{/if}
				<div class="coords">
					{#if welcome.coordinators.length}
						<h3>{welcome.coordinators.length === 1 ? 'Your coordinator' : 'Your coordinators'}</h3>
						<ul class="people">
							{#each welcome.coordinators as c (c)}
								<li><Avatar name={c} size={32} /><span>{c}</span></li>
							{/each}
						</ul>
						<p class="muted">Ask them anything, however small.</p>
					{:else}
						<p class="muted">Ask whoever invited you, however small the question.</p>
					{/if}
				</div>
				<div class="foot">
					<Button href="/my/first-sunday" iconEnd="arrow-right">Read the First Sunday pack</Button>
				</div>
			</Card>

			{#each welcome.jobs as j (j.job)}
				<Card title="Where to start" figure="{j.done} of {j.total}" job={j.tone as Tone}>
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
				</Card>
			{:else}
				<Card title="Where to start">
					<p>Not sure which job yet? That is normal. Watch first, then pick one that looks fun.</p>
					<div class="foot">
						<Button variant="secondary" full href="/my/learn/paths">See the job paths</Button>
					</div>
				</Card>
			{/each}
		</div>
		{#if setup}<div class="slot">{@render setup()}</div>{/if}
	</div>
</section>

<style>
	.welcome {
		container: welcome / inline-size;
		display: flex;
		flex-direction: column;
		gap: var(--s-3);
		min-width: 0;
	}
	.head {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-end;
		justify-content: space-between;
		gap: var(--s-2) var(--s-4);
	}
	h2 {
		margin: 0;
		font-size: var(--t-xl);
		font-weight: 700;
	}
	p {
		margin: 0;
	}
	.head p,
	.muted {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	/* Wide: your day and your jobs side by side, Get set up in its own column beside them. */
	.cols {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--gutter);
		align-items: start;
	}
	@container welcome (min-width: 58rem) {
		.cols:has(> .slot > :global(*)) {
			grid-template-columns: minmax(0, 1fr) minmax(20rem, 24rem);
		}
	}
	.cards {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 18rem), 1fr));
		gap: var(--gutter);
		align-items: stretch;
		min-width: 0;
	}
	.coords {
		display: grid;
		gap: var(--s-2);
		padding-top: var(--s-3);
		border-top: 1px solid var(--ln);
	}
	h3 {
		margin: 0;
		font-size: var(--t-sm);
		font-weight: 700;
		color: var(--ink2);
	}
	.cards > :global(*) {
		min-width: 0;
	}
	.slot {
		min-width: 0;
	}
	.slot:empty {
		display: none;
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
	.people,
	.steps {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: var(--s-2);
	}
	.people {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-3) var(--s-5);
	}
	.people li {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		font-weight: 600;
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
		background: var(--sf2);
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
