<script lang="ts">
	// The "Now" panel while a service is being called: who is calling, the clocks, the item that
	// is on with your cue large, and the one that is next. "On now" is a word, a solid outline and
	// first place; "Next" a word, a dashed outline and second place: never colour alone. Fixed
	// heights, so a new item never moves the page. docs/DESIGN.md "Live Sunday".
	import Icon from '../Icon.svelte';
	import Button from '../ui/Button.svelte';
	import Chip from '../ui/Chip.svelte';
	import StatusLamp from '../ui/StatusLamp.svelte';
	import Sheet from '../ui/Sheet.svelte';
	import BoothDim from './BoothDim.svelte';
	import { cueFor, runItems, secondsSince, nextIndex } from '#lib/live-run.js';
	import { readoutTime } from '#lib/console.js';
	import { JOB_ICON, JOB_NAMES, KIND_ICON } from '#lib/cue-grid.js';
	import { kindLabel } from '#lib/content/order.js';
	import { rise } from '#lib/motion.js';
	import type { LiveRunClient } from '#lib/live-run-client.svelte.js';
	import type { JobTone } from '#lib/team.js';

	let {
		lr,
		jobs,
		orderHref
	}: {
		lr: LiveRunClient;
		/** Whose cue to show: your jobs on this service, else the one picked on the page. */
		jobs: JobTone[];
		/** On This Sunday: the way to the call screen or the whole order. */
		orderHref?: string;
	} = $props();

	const run = $derived(lr.state.run!);
	const items = $derived(runItems(run.order));
	const current = $derived(items[run.current]);
	const upNext = $derived(nextIndex(run.current, run.standby, items.length));
	const next = $derived(items[upNext]);
	const mine = $derived(lr.state.mine.length > 0);
	const jobWord = $derived(jobs.map((j) => JOB_NAMES[j]).join(' and '));
	const nowCue = $derived(cueFor(current, jobs));
	const nextCue = $derived(cueFor(next, jobs));
	const total = $derived(readoutTime(secondsSince(run.startedAt, lr.clock, lr.offset)));
	const onItem = $derived(readoutTime(secondsSince(run.itemStartedAt, lr.clock, lr.offset)));
	const lost = $derived(lr.offline ? 'Reconnecting' : run.callerAway ? 'Caller reconnecting' : '');
	let confirmTake = $state(false);

	async function take() {
		await lr.call('takeover', { expected: run.caller });
		confirmTake = false;
	}
</script>

<section class="live" aria-label="Live service" data-tour="live-now" data-tour-quiet>
	<div class="top">
		<StatusLamp state="live" />
		<p class="who">
			<strong>{run.service}</strong>
			<span>{run.youAreCaller ? 'You are calling' : `${run.caller} is calling`}</span>
		</p>
		<p class="since">
			<Icon name="clock" size={16} stroke={2.3} /><span class="readout">{total}</span>
			<span class="visually-hidden">since the service started</span>
		</p>
		<p class="lost" role="status">
			{#if lost}
				<span class="flag warn"><Icon name="alert" size={16} stroke={2.4} />{lost}</span>
			{/if}
		</p>
	</div>
	<div class="opts">
		<span class="flag wake">
			<Icon name={lr.wake === 'on' ? 'sun' : 'clock'} size={16} stroke={2.4} />
			{lr.wake === 'on' ? 'Screen stays on' : 'Screen may sleep'}
		</span>
		<BoothDim {lr} />
		{#if run.youAreCaller}
			<Chip
				label="One-tap Go"
				icon="bolt"
				selected={lr.single}
				onclick={() => lr.setPref('single', !lr.single)}
			/>
		{:else}
			<Chip
				label="Buzz on change"
				icon="phone"
				selected={lr.haptic}
				onclick={() => lr.setPref('haptic', !lr.haptic)}
			/>
		{/if}
		{#if lr.state.canCall && !run.youAreCaller}
			<Button variant="secondary" icon="hand" onclick={() => (confirmTake = true)}>
				Take over
			</Button>
		{/if}
	</div>

	{#if lr.state.flags.length}
		<ul class="flags" aria-label="Problems told to the caller">
			{#each lr.state.flags as f (f.id)}
				<li in:rise={{ duration: 160, y: 4 }}>
					<Icon name="hand" size={20} stroke={2.2} />
					<span>
						{#if f.mine && !lr.state.canCall}
							You told {run.caller} you have a problem
						{:else}
							<strong>{f.job || 'Team'}:</strong>
							{f.first} has a problem
						{/if}
					</span>
					<Button
						variant="secondary"
						busy={lr.busy}
						onclick={() =>
							lr.state.canCall
								? lr.call('clear-flag', { flagId: f.id })
								: lr.say('unflag', { flagId: f.id })}
					>
						{f.mine && !lr.state.canCall ? "It's sorted" : 'Clear'}
					</Button>
				</li>
			{/each}
		</ul>
	{/if}

	<div class="cards">
		<article class="now" aria-label="On now">
			<p class="tag">
				<span class="word on"><Icon name="play" size={14} stroke={2.6} />On now</span>
				<span class="n">{run.current + 1} of {items.length}</span>
				<span class="el"><span class="readout">{onItem}</span> on this</span>
			</p>
			{#key `${run.id}-${run.current}`}
				<div class="body" in:rise={{ duration: 170, y: 10 }}>
					<h2>{current.title}</h2>
					<p class="kind" style:--k="var(--k-{current.kind})">
						<span>
							<Icon name={KIND_ICON[current.kind]} size={14} stroke={2.4} />{kindLabel(
								current.kind
							)}
						</span>
						{current.section}
					</p>
					{#if jobs.length}
						<p class="cuelabel" style:--jc="var(--{jobs[0]})">
							<Icon name={JOB_ICON[jobs[0]]} size={16} stroke={2.4} />
							{mine ? 'Your cue, ' : 'Cue for '}{jobWord}
						</p>
						<p class="cue" class:calm={!nowCue}>
							{nowCue ?? `Nothing new for ${jobWord} on this one. Stay as you are.`}
						</p>
					{:else}
						<p class="cue calm">You have no job on this service.</p>
					{/if}
				</div>
			{/key}
		</article>
		<article class="next" aria-label="Next">
			<p class="tag">
				<span class="word nx">
					<Icon name="arrow-right" size={14} stroke={2.6} />Next
				</span>
				{#if run.standby !== null}
					<span class="stby" in:rise={{ duration: 160, y: 4 }}>
						<Icon name="hand" size={14} stroke={2.4} />Standby
					</span>
				{/if}
			</p>
			{#key `${run.id}-${upNext}`}
				<div class="body" in:rise={{ duration: 170, y: 10 }}>
					<h2>{next?.title ?? 'End of service'}</h2>
					{#if jobs.length && next}
						<p class="cue sm" class:calm={!nextCue}>
							{nextCue ?? `Nothing new for ${jobWord}`}
						</p>
					{/if}
				</div>
			{/key}
			{#if orderHref}
				<p class="more">
					<Button variant="secondary" icon="list" href={orderHref} full>
						{run.youAreCaller ? 'Open the call screen' : 'Follow the whole order'}
					</Button>
				</p>
			{/if}
		</article>
	</div>

	<p class="visually-hidden" aria-live="assertive">On now: {current.title}</p>
</section>

<Sheet bind:open={confirmTake} title="Take over the call?">
	<p>
		{run.caller} is calling the {run.service} service. If you take over, your Go moves everyone's screens
		and theirs stops working. It is noted.
	</p>
	{#snippet footer()}
		<Button icon="hand" busy={lr.busy} onclick={take}>Take over the call</Button>
		<Button variant="secondary" onclick={() => (confirmTake = false)}>
			Leave it with {run.caller}
		</Button>
	{/snippet}
</Sheet>

<style>
	.live {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--s-3);
		min-width: 0;
	}
	.top {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2) var(--s-3);
		padding: var(--s-2) var(--s-3);
		border-radius: var(--r-lg);
		background: var(--sf);
		box-shadow: var(--e-1);
	}
	p {
		margin: 0;
	}
	.who {
		display: flex;
		flex-wrap: wrap;
		gap: 0 var(--s-2);
		color: var(--ink2);
	}
	.who strong {
		color: var(--ink);
	}
	.since {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		color: var(--ink2);
	}
	.lost:empty {
		display: none;
	}
	.opts {
		order: 3;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2);
	}
	@media (min-width: 768px) {
		.live {
			grid-template-columns: auto minmax(0, 1fr);
			column-gap: 0;
		}
		.live > :global(*) {
			grid-column: 1 / -1;
		}
		/* One bar behind both halves of the top row. */
		.live::before {
			content: '';
			grid-column: 1 / -1;
			grid-row: 1;
			border-radius: var(--r-lg);
			background: var(--sf);
			box-shadow: var(--e-1);
		}
		.live > .top {
			grid-column: 1;
			grid-row: 1;
			position: relative;
			background: none;
			box-shadow: none;
		}
		.live > .opts {
			grid-column: 2;
			grid-row: 1;
			position: relative;
			order: 0;
			align-content: center;
			justify-content: flex-end;
			padding: var(--s-2) var(--s-3);
		}
	}
	.flag {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		font-size: var(--t-sm);
		font-weight: 700;
		white-space: nowrap;
	}
	.flag.warn {
		padding: 4px 10px;
		border-radius: var(--r-pill);
		background: var(--warnbg);
		color: var(--warn);
	}
	.flag.wake {
		color: var(--ink3);
		font-weight: 600;
	}
	/* A problem someone told the caller about: amber, a hand and words. Never red. */
	.flags {
		display: grid;
		gap: var(--s-2);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.flags li {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		padding: var(--s-2) var(--s-3);
		border-radius: var(--r-lg);
		background: var(--warnbg);
		box-shadow: inset 0 0 0 2px var(--warn);
		color: var(--ink);
	}
	.flags li > span {
		flex: 1;
		min-width: 0;
	}
	.cards {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--s-3);
		min-width: 0;
	}
	@media (min-width: 768px) {
		.cards {
			grid-template-columns: minmax(0, 2fr) minmax(0, 1fr);
		}
	}
	article {
		display: flex;
		flex-direction: column;
		gap: var(--s-2);
		min-width: 0;
		padding: var(--s-3) var(--s-4) var(--s-4);
		border-radius: var(--r-lg);
		background: var(--sf);
	}
	.now {
		box-shadow: inset 0 0 0 3px var(--acc);
	}
	.next {
		border: 2px dashed var(--ln2);
	}
	.tag {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		min-height: 1.75rem;
		font-size: var(--t-sm);
		color: var(--ink2);
		white-space: nowrap;
	}
	.word,
	.stby {
		display: inline-flex;
		align-items: center;
		gap: 5px;
		padding: 2px 10px 2px 8px;
		border-radius: var(--r-pill);
		font-weight: 700;
	}
	.word.on {
		background: var(--acc);
		color: var(--btnink);
	}
	.word.nx {
		box-shadow: inset 0 0 0 2px var(--ln2);
		color: var(--ink);
	}
	.stby {
		background: var(--warnbg);
		color: var(--warn);
	}
	.el {
		margin-left: auto;
	}
	.body {
		display: flex;
		flex-direction: column;
		gap: var(--s-1);
		min-width: 0;
	}
	/* Fixed room for each line, so a long title or cue never moves the page. */
	h2 {
		margin: 0;
		font-size: var(--t-xl);
		line-height: 1.2;
		height: 1.2em;
		overflow: hidden;
		white-space: nowrap;
		text-overflow: ellipsis;
	}
	.next h2 {
		font-size: var(--t-lg);
		white-space: normal;
		height: 2.4em;
	}
	.kind {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		font-size: var(--t-sm);
		color: var(--ink3);
		white-space: nowrap;
		overflow: hidden;
	}
	.kind span {
		display: inline-flex;
		align-items: center;
		gap: 5px;
		padding: 1px 8px 1px 6px;
		border-radius: var(--r-pill);
		background: var(--k);
		color: var(--kink);
		font-size: var(--t-xs);
		font-weight: 700;
	}
	.cuelabel {
		display: flex;
		align-items: center;
		gap: 6px;
		margin-top: var(--s-1);
		font-size: var(--t-sm);
		font-weight: 700;
		color: var(--jc);
	}
	.cue {
		font-size: var(--t-xl);
		font-weight: 700;
		line-height: 1.25;
		height: 2.5em;
		display: -webkit-box;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		overflow: hidden;
		overflow-wrap: anywhere;
	}
	.cue.sm {
		font-size: var(--t-base);
		font-weight: 600;
	}
	.cue.calm {
		font-size: var(--t-md);
		font-weight: 600;
		color: var(--ink2);
		height: 3.4em;
		-webkit-line-clamp: 3;
		line-clamp: 3;
	}
	.cue.sm.calm {
		font-size: var(--t-base);
		height: 2.5em;
	}
	.more {
		margin-top: auto;
	}
	/* Wide: a shorter panel, so the grid under it keeps its rows. */
	@media (min-width: 1024px) {
		article {
			gap: var(--s-1);
			padding: var(--s-2) var(--s-4) var(--s-3);
		}
		h2 {
			font-size: var(--t-lg);
		}
		.cue,
		.cue.calm {
			font-size: var(--t-lg);
			height: 1.35em;
			-webkit-line-clamp: 1;
			line-clamp: 1;
		}
		.cue.calm {
			font-size: var(--t-base);
		}
		.cue.sm,
		.cue.sm.calm {
			font-size: var(--t-base);
			height: 1.4em;
		}
	}
	@media (max-width: 767px) {
		h2 {
			font-size: var(--t-lg);
		}
		.cue {
			font-size: var(--t-lg);
			height: 3.75em;
			-webkit-line-clamp: 3;
			line-clamp: 3;
		}
		.next h2 {
			height: 2.4em;
			font-size: var(--t-md);
		}
		.next {
			padding: var(--s-2) var(--s-3);
			gap: var(--s-1);
		}
		.cue.calm,
		.cue.sm,
		.cue.sm.calm {
			height: 2.9em;
			font-size: var(--t-base);
			-webkit-line-clamp: 2;
			line-clamp: 2;
		}
	}
</style>
