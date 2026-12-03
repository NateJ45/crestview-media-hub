<script lang="ts">
	// The lead of My Sundays for someone whose planned first Sunday comes before any Sunday of
	// their own on the rota: "shadowing". No answer to give (the day is planned with them), who
	// they are with, and the way into the First Sunday pack. One "next" Sunday everywhere: this
	// is the same date the Getting started panel and the pack name.
	import Avatar from '../ui/Avatar.svelte';
	import Button from '../ui/Button.svelte';
	import Card from '../ui/Card.svelte';
	import JobCell from '../ui/JobCell.svelte';
	import StatusMark from '../ui/StatusMark.svelte';
	import { longDate } from '#lib/team.js';

	let {
		plan,
		daysTo
	}: {
		plan: { date: string; job: string; jobLabel: string; tone: string; buddy: string };
		daysTo: number;
	} = $props();
	type Tone = 'sound' | 'pp' | 'stream' | 'cam' | 'photo' | 'video';
</script>

<Card tone="sky" elevation="lifted" wash={plan.tone} pad="lg" label="Your first Sunday">
	<div class="shadow">
		<div class="head">
			<h2 class="date">{longDate(plan.date)}</h2>
			<p class="when">
				{#if daysTo > 1}In {daysTo} days{:else}{daysTo === 0 ? 'Today' : 'Tomorrow'}{/if}
			</p>
		</div>
		<p class="state"><StatusMark tone="neutral">Shadowing: nothing to confirm</StatusMark></p>
		<dl class="facts" data-tour="ticket-when">
			<div>
				<dt>You're watching</dt>
				<dd><JobCell job={plan.tone as Tone} name={plan.jobLabel} /></dd>
			</div>
			{#if plan.buddy}
				<div>
					<dt>With</dt>
					<dd class="who">
						<Avatar name={plan.buddy} size={40} />
						<a href="/my/team?who={encodeURIComponent(plan.buddy)}">{plan.buddy}</a>
					</dd>
				</div>
			{/if}
		</dl>
		<div class="acts">
			<Button href="/my/first-sunday" icon="route" full>Your First Sunday pack</Button>
			<Button variant="secondary" href="/my/this-sunday/order" full>Order of service</Button>
		</div>
	</div>
</Card>

<style>
	.shadow {
		display: flex;
		flex-direction: column;
		gap: var(--s-4);
	}
	.head {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: var(--s-1) var(--s-4);
	}
	.date {
		margin: 0;
		font-size: var(--t-2xl);
		font-weight: var(--w-bold);
	}
	.when {
		margin: 0;
		color: var(--ink3);
		font-size: var(--t-sm);
	}
	.state {
		margin: 0;
	}
	.facts {
		display: grid;
		gap: var(--s-3) var(--s-8);
		margin: 0;
		padding: var(--s-4) 0;
		border-block: 1px solid var(--ln);
	}
	dt {
		color: var(--ink3);
		font-size: var(--t-sm);
		font-weight: var(--w-medium);
	}
	dd {
		margin: var(--s-1) 0 0;
	}
	.who {
		display: flex;
		align-items: center;
		gap: var(--s-3);
	}
	.who a {
		display: inline-flex;
		align-items: center;
		min-height: var(--tap);
	}
	.acts {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: var(--s-3);
	}
	@media (min-width: 720px) {
		.facts {
			grid-template-columns: auto 1fr;
		}
	}
</style>
