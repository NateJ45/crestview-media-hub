<script lang="ts">
	// The "Now" panel while a service is being called: one bar (who is calling, the clocks, End for
	// a coordinator, and a progress strip across the foot of it), the stations strip for a caller,
	// then the item before (a phone only), the item that is on with your cue large, and the one
	// that is next. "On now" is a word, a solid outline and first place; "Next" a word, a dashed
	// outline and second place: never colour alone. Fixed heights, so a new item never moves the
	// page. docs/DESIGN.md "Live Sunday".
	import { jobName } from '#lib/catalog.js';
	import Icon from '../Icon.svelte';
	import Button from '../ui/Button.svelte';
	import Chip from '../ui/Chip.svelte';
	import StatusLamp from '../ui/StatusLamp.svelte';
	import StatusChip from '../ui/StatusChip.svelte';
	import SettingRow from '../ui/SettingRow.svelte';
	import Sheet from '../ui/Sheet.svelte';
	import BigCue from './BigCue.svelte';
	import BoothDim from './BoothDim.svelte';
	import LiveChat from './LiveChat.svelte';
	import LiveTalk from './LiveTalk.svelte';
	import LiveEnd from './LiveEnd.svelte';
	import LiveOffer from './LiveOffer.svelte';
	import LiveStage from './LiveStage.svelte';
	import { cueIn } from './cue-motion.js';
	import { bigCue } from './big-cue.svelte.js';
	import { edgeFade } from '#lib/edge-fade.js';
	import { runName, runWords } from '#lib/run-name.js';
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
	const before = $derived(run.current > 0 ? items[run.current - 1] : undefined);
	const upNext = $derived(nextIndex(run.current, run.standby, items.length));
	const next = $derived(items[upNext]);
	const mine = $derived(lr.state.mine.length > 0);
	const jobWord = $derived(jobs.map((j) => JOB_NAMES[j]).join(' and '));
	const nowCue = $derived(cueFor(current, jobs));
	const nextCue = $derived(cueFor(next, jobs));
	const pct = $derived(items.length ? Math.round(((run.current + 1) / items.length) * 100) : 0);
	/** Every job's cue on the item on now, for a screen with no job of its own (the caller). */
	const allCues = $derived(
		run.order.jobs
			.map((j) => ({ job: j, cue: current?.cues[j] ?? null }))
			.filter((c): c is { job: JobTone; cue: string } => !!c.cue)
	);
	const total = $derived(readoutTime(secondsSince(run.startedAt, lr.clock, lr.offset)));
	const onItem = $derived(readoutTime(secondsSince(run.itemStartedAt, lr.clock, lr.offset)));
	const stations = $derived(lr.state.stations);
	const followers = $derived(stations.filter((x) => x.following).length);
	let confirmTake = $state(false);
	let big = $state(false);
	/** The caller's "Run options" sheet (below 1024px). */
	let options = $state(false);
	const wakeWord = $derived(lr.wake === 'on' ? 'Screen stays on' : 'Screen may sleep');

	/** A follower's "Screen" sheet (below 720px): the wake word, Booth dim, Buzz on change. */
	let screen = $state(false);
	// One Big cue on the page: the live dock's button asks, this panel opens it (and shuts the
	// Screen sheet first: one overlay at a time).
	$effect(() => {
		bigCue.can = jobs.length > 0;
		return () => {
			bigCue.can = false;
		};
	});
	$effect(() => {
		if (!bigCue.ask) return;
		bigCue.ask = false;
		screen = false;
		chat = false;
		big = true;
	});
	/** The crew chat sheet (team chat step 5). Opening it shuts the other sheets: one at a time. */
	let chat = $state(false);
	$effect(() => {
		if (!chat) return;
		screen = false;
		options = false;
		big = false;
	});

	async function take() {
		await lr.call('takeover', { expected: run.caller });
		confirmTake = false;
	}
</script>

<section
	class="live num-mono"
	aria-label="Live service"
	data-tour="live-now"
	data-tour-quiet
	data-no-ctx
>
	<div class="bar">
		<div class="top">
			<StatusLamp state="live" />
			<p class="who">
				<strong>{runName(run)}</strong>
				<span>{run.youAreCaller ? 'You are calling' : `${run.caller} is calling`}</span>
			</p>
			<p class="since">
				<Icon name="clock" size={16} stroke={2.3} /><span class="readout">{total}</span>
				<span class="visually-hidden">since the service started</span>
			</p>
			{#if !run.youAreCaller}
				<!-- A follower on a phone (wave 2.2): the device options are one button here. -->
				<span class="fscreen">
					<Button
						variant="secondary"
						size="sm"
						icon="sliders"
						aria-label="Screen options"
						title="Screen options"
						onclick={() => (screen = true)}
					>
						<span class="fs-word">Screen</span>
					</Button>
				</span>
			{/if}
			<!-- Team chat step 5: the crew room in a sheet, drawn only when there is one to open. -->
			<LiveChat service={run.service} bind:open={chat} />
			<!-- Voice rooms: crew voice for this service's crew room, drawn only when voice is on. -->
			<LiveTalk service={run.service} />
		</div>
		<div class="opts">
			{#if run.youAreCaller}
				<!-- The caller (wave 2.5). From 1024px the options sit in the bar; below it one "Run
				     options" button opens them as rows, so the bar keeps to one line on a phone. -->
				<div class="wide">
					<span class="flag wake">
						<Icon name={lr.wake === 'on' ? 'sun' : 'clock'} size={16} stroke={2.4} />
						{wakeWord}
					</span>
					<BoothDim {lr} />
					{#if jobs.length}
						<Chip label="Big cue" icon="megaphone" onclick={() => (big = true)} />
					{/if}
					<Chip
						label="One-tap Go"
						icon="bolt"
						selected={lr.single}
						onclick={() => lr.setPref('single', !lr.single)}
					/>
				</div>
				<div class="narrow">
					<Button variant="secondary" size="sm" icon="sliders" onclick={() => (options = true)}>
						Run options
					</Button>
				</div>
			{:else}
				<!-- A follower (wave 2.2). From 720px the options sit in the bar; below it they are behind
				     "Screen" in the top row and Big cue is in the dock, so On now is first on a phone. -->
				<div class="fwide">
					<span class="flag wake">
						<Icon name={lr.wake === 'on' ? 'sun' : 'clock'} size={16} stroke={2.4} />
						{wakeWord}
					</span>
					<BoothDim {lr} />
					{#if jobs.length}
						<Chip label="Big cue" icon="megaphone" onclick={() => (big = true)} />
					{/if}
					<Chip
						label="Buzz on change"
						icon="phone"
						selected={lr.haptic}
						onclick={() => lr.setPref('haptic', !lr.haptic)}
					/>
				</div>
				{#if lr.state.canCall}
					<Button variant="secondary" icon="hand" onclick={() => (confirmTake = true)}>
						Take over
					</Button>
				{/if}
			{/if}
			<LiveStage />
			<LiveEnd {lr} />
		</div>
		<div
			class="prog"
			role="progressbar"
			aria-label="Where the service is"
			aria-valuemin={1}
			aria-valuemax={items.length}
			aria-valuenow={run.current + 1}
			aria-valuetext="Item {run.current + 1} of {items.length}"
		>
			<span class="fill" style:width="{pct}%"></span>
		</div>
	</div>

	{#if stations.length}
		<div
			class="stations"
			role="group"
			aria-label="Stations: {followers} of {stations.length} following"
		>
			<ul use:edgeFade>
				{#each stations as x, i (x.role + i)}
					<li class:on={x.following} class:open={!x.first}>
						<span class="dot" aria-hidden="true"></span>
						<strong>{jobName(x.role)}</strong>
						{#if x.first}<span class="nm">{x.first}</span>{/if}
						<span class="st">{!x.first ? 'Needed' : x.following ? 'Following' : 'Not on yet'}</span>
					</li>
				{/each}
			</ul>
		</div>
	{/if}

	{#if run.youAreCaller}<LiveOffer {lr} />{/if}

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
		<article class="prev" aria-label="Before">
			<span class="word bf">Before</span>
			<span class="pt">{before ? `${before.n}. ${before.title}` : 'Start of the service'}</span>
		</article>
		<article class="now" aria-label="On now">
			<p class="tag">
				<span class="word on"><Icon name="play" size={14} stroke={2.6} />On now</span>
				<span class="n">{run.current + 1} of {items.length}</span>
				<span class="el"><span class="readout">{onItem}</span> on this</span>
			</p>
			{#key `${run.id}-${run.current}`}
				<div class="body" in:cueIn>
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
						<div class="cuebox" style:--jc="var(--{jobs[0]})">
							<p class="cuelabel">
								<Icon name={JOB_ICON[jobs[0]]} size={16} stroke={2.4} />
								{mine ? 'Your cue, ' : 'Cue for '}{jobWord}
							</p>
							<p class="cue" class:calm={!nowCue}>
								{nowCue ?? `Nothing new for ${jobWord} on this one. Stay as you are.`}
							</p>
						</div>
					{:else}
						<ul
							class="allcues"
							style:--rows={Math.min(4, Math.max(1, run.order.jobs.length))}
							aria-label="Every job's cue on this item"
						>
							{#each allCues.slice(0, 4) as c (c.job)}
								<li style:--jc="var(--{c.job})">
									<span class="jn">
										<Icon name={JOB_ICON[c.job]} size={16} stroke={2.4} />{JOB_NAMES[c.job]}
									</span>
									<span class="jt">{c.cue}</span>
								</li>
							{/each}
							{#if !allCues.length}<li class="none">No job has a cue on this one.</li>{/if}
						</ul>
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
				<div class="body" in:cueIn>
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

<BigCue {lr} {jobs} bind:open={big} />

{#if run.youAreCaller}
	<Sheet bind:open={options} title="Run options" closeLabel="Done">
		<div class="rows">
			<SettingRow
				inline
				label="Screen"
				hint={lr.wake === 'on'
					? 'It stays awake while this page is in front.'
					: 'This phone may let the screen sleep.'}
			>
				<StatusChip
					tone="neutral"
					icon={lr.wake === 'on' ? 'sun' : 'clock'}
					label={lr.wake === 'on' ? 'Stays on' : 'May sleep'}
				/>
			</SettingRow>
			<SettingRow inline label="Booth dim" hint="Darker screen for a dark booth.">
				<Chip
					label={lr.dim ? 'On' : 'Off'}
					icon="bulb"
					selected={lr.dim}
					onclick={() => lr.setPref('dim', !lr.dim)}
				/>
			</SettingRow>
			<SettingRow
				inline
				label="One-tap Go"
				hint="Go without a Standby first. Ending the service still asks."
			>
				<Chip
					label={lr.single ? 'On' : 'Off'}
					icon="bolt"
					selected={lr.single}
					onclick={() => lr.setPref('single', !lr.single)}
				/>
			</SettingRow>
			{#if jobs.length}
				<SettingRow inline label="Big cue" hint="Your cue in large type, across the screen.">
					<Button
						variant="secondary"
						size="sm"
						icon="megaphone"
						onclick={() => {
							options = false;
							big = true;
						}}
					>
						Open
					</Button>
				</SettingRow>
			{/if}
		</div>
	</Sheet>
{/if}

{#if !run.youAreCaller}
	<Sheet bind:open={screen} title="Screen" closeLabel="Done">
		<div class="rows">
			<SettingRow
				inline
				label="Screen"
				hint={lr.wake === 'on'
					? 'It stays awake while this page is in front.'
					: 'This phone may let the screen sleep.'}
			>
				<StatusChip
					tone="neutral"
					icon={lr.wake === 'on' ? 'sun' : 'clock'}
					label={lr.wake === 'on' ? 'Stays on' : 'May sleep'}
				/>
			</SettingRow>
			<SettingRow inline label="Booth dim" hint="Darker screen for a dark booth.">
				<Chip
					label={lr.dim ? 'On' : 'Off'}
					icon="bulb"
					selected={lr.dim}
					onclick={() => lr.setPref('dim', !lr.dim)}
				/>
			</SettingRow>
			<SettingRow inline label="Buzz on change" hint="A short buzz when the item changes.">
				<Chip
					label={lr.haptic ? 'On' : 'Off'}
					icon="phone"
					selected={lr.haptic}
					onclick={() => lr.setPref('haptic', !lr.haptic)}
				/>
			</SettingRow>
		</div>
	</Sheet>
{/if}

<Sheet bind:open={confirmTake} title="Take over the call?" width="narrow">
	<p>
		{run.caller} is calling {runWords(run)}. If you take over, your Go moves everyone's screens and
		theirs stops working. It is noted.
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
	p {
		margin: 0;
	}
	/* One surface: the top row, the options and, along the foot, the progress strip. */
	.bar {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		min-width: 0;
		border-radius: var(--r-lg);
		background: var(--sf);
		box-shadow: var(--elev-lifted);
		overflow: hidden;
	}
	.top {
		display: flex;
		flex: 1 1 auto;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2) var(--s-3);
		padding: var(--s-2) var(--s-3);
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
		gap: var(--s-1h);
		color: var(--ink2);
	}
	/* The options wrap, so every control (End service included) is on screen at 320 and 390 wide,
	   never off to the side. */
	.opts {
		order: 3;
		display: flex;
		flex: 1 1 100%;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2);
		padding: var(--s-h) var(--s-3) var(--s-2);
	}
	/* The progress strip: where the service is, along the whole width. */
	.prog {
		order: 4;
		flex: 1 1 100%;
		height: 6px;
		background: var(--sf2);
	}
	.fill {
		display: block;
		height: 100%;
		background: var(--acc);
		transition: width var(--dur-move) var(--ease-out);
	}
	@media (min-width: 720px) {
		.opts {
			order: 0;
			flex: 0 1 auto;
			justify-content: flex-end;
			padding: var(--s-2) var(--s-3);
		}
	}
	/* The caller's options: in the bar from 1024px, behind "Run options" below it. */
	.wide {
		display: none;
	}
	.narrow {
		display: flex;
	}
	@media (min-width: 1024px) {
		.wide {
			display: contents;
		}
		.narrow {
			display: none;
		}
	}
	/* A follower's options: in the bar from 720px; below it behind "Screen" in the top row. With
	   nothing else to hold (no Take over, no End) the options row is not drawn on a phone. */
	.fwide {
		display: contents;
	}
	.fscreen {
		display: none;
	}
	@media (max-width: 719.98px) {
		.fwide {
			display: none;
		}
		.fscreen {
			display: inline-flex;
			flex: none;
			margin-left: auto;
		}
		/* One row at 375: the service and who is calling stack in the room that is left, so the
		   bar is one line of controls and On now starts higher. */
		.top:has(> .fscreen) {
			flex-wrap: nowrap;
			gap: var(--s-2);
		}
		.top:has(> .fscreen) .who {
			flex: 1 1 0;
			min-width: 0;
			line-height: var(--lh-snug);
		}
		.top:has(> .fscreen) .since {
			flex: none;
		}
		.opts:has(> .fwide):not(:has(> :global(.btn))) {
			display: none;
		}
	}
	/* The narrowest phones (320): the clock loses its icon and the bar its side padding, so the
	   Screen button is never clipped by the bar. */
	@media (max-width: 479.98px) {
		.top:has(> .fscreen) {
			padding-inline: var(--s-2);
			gap: var(--s-1h);
		}
		.top:has(> .fscreen) .since :global(svg) {
			display: none;
		}
	}
	/* A follower's phone, height first (375x667: On now with your cue and the Next title sit
	   above the dock): room comes from gaps and from "Next" sharing a row with its title, as
	   "Before" does, never from text size. The word column keeps the Standby pill's width, so
	   Standby arriving moves nothing. */
	@media (max-width: 719.98px) {
		.live:has(.fscreen) {
			gap: var(--s-2);
		}
		.live:has(.fscreen) .prev {
			padding-block: var(--s-1);
		}
		.live:has(.fscreen) .now {
			padding: var(--s-2) var(--s-3) var(--s-3);
		}
		.live:has(.fscreen) .next {
			display: grid;
			grid-template-columns: auto minmax(0, 1fr);
			align-items: start;
			column-gap: var(--s-3);
		}
		.live:has(.fscreen) .next .tag {
			flex-direction: column;
			align-items: flex-start;
			gap: var(--s-1);
			min-width: 6rem; /* raw-ok: the Standby pill's width, so it never moves the title */
		}
		.live:has(.fscreen) .next .more {
			grid-column: 1 / -1;
		}
	}
	/* The narrowest phones keep the icon; the button's name says the rest. */
	@media (max-width: 479.98px) {
		.fs-word {
			display: none;
		}
	}
	/* Rows in the sheet: the sheet pads, a hairline divides. */
	.rows {
		--card-pad: 0;
	}
	.rows > :global(* + *) {
		border-top: 1px solid var(--ln);
	}
	.flag {
		display: inline-flex;
		align-items: center;
		gap: var(--s-1h);
		font-size: var(--t-sm);
		font-weight: var(--w-bold);
		white-space: nowrap;
	}
	.flag.wake {
		color: var(--ink3);
		font-weight: var(--w-semi);
	}
	@media (max-width: 719.98px) {
		.flag.wake {
			display: none;
		}
	}
	/* Who is on the screen: a dot, the job, the first name and a word. Never red, never colour
	   alone ("Following", "Not on yet", "Needed"). */
	.stations ul {
		display: flex;
		flex-wrap: nowrap;
		gap: var(--s-2);
		margin: 0;
		padding: var(--s-h);
		list-style: none;
		overflow-x: auto;
		scrollbar-width: none;
	}
	.stations ul::-webkit-scrollbar {
		display: none;
	}
	.stations li {
		display: inline-flex;
		flex: none;
		align-items: center;
		gap: var(--s-1h);
		padding: var(--s-1) var(--s-3) var(--s-1) var(--s-2h);
		border-radius: var(--r-pill);
		background: var(--sf);
		box-shadow: var(--ring-firm);
		font-size: var(--t-xs);
		color: var(--ink2);
		white-space: nowrap;
	}
	.stations li strong {
		color: var(--ink);
	}
	.stations .dot {
		width: 10px;
		height: 10px;
		border-radius: 50%;
		box-shadow: inset 0 0 0 var(--ring-w-2) var(--ink3);
	}
	.stations li.on .dot {
		background: var(--ok);
		box-shadow: none;
	}
	.stations li.on {
		background: var(--okbg);
		box-shadow: inset 0 0 0 var(--ring-w-1) var(--ok);
	}
	.stations .st {
		font-weight: var(--w-bold);
		color: var(--ink);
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
		box-shadow: var(--ring-warn);
		color: var(--ink);
	}
	.flags li > span {
		flex: 1;
		min-width: 0;
	}
	.cards {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--s-2);
		min-width: 0;
	}
	@media (min-width: 720px) {
		.cards {
			grid-template-columns: minmax(0, 2fr) minmax(0, 1fr);
			gap: var(--s-3);
		}
		.prev {
			display: none;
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
	/* The item before: one quiet line, so the three read in order (before, now, next). */
	.prev {
		flex-direction: row;
		align-items: center;
		gap: var(--s-3);
		padding: var(--s-2) var(--s-3);
		background: var(--sf2);
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.prev .pt {
		min-width: 0;
		overflow: hidden;
		white-space: nowrap;
		text-overflow: ellipsis;
	}
	.now {
		box-shadow: var(--ring-acc);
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
		gap: var(--s-1h);
		padding: var(--s-h) var(--s-2h) var(--s-h) var(--s-2);
		border-radius: var(--r-pill);
		font-weight: var(--w-bold);
	}
	.word.on {
		background: var(--acc);
		color: var(--btnink);
	}
	.word.nx,
	.word.bf {
		box-shadow: var(--ring-2);
		color: var(--ink);
		font-size: var(--t-xs);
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
		line-height: var(--lh-head);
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
		gap: var(--s-1h);
		padding: 1px var(--s-2) 1px var(--s-1h);
		border-radius: var(--r-pill);
		background: var(--k);
		color: var(--kink);
		font-size: var(--t-xs);
		font-weight: var(--w-bold);
	}
	/* Your station's cue, called out: the job's colour as a bar and a wash, its name above. */
	.cuebox {
		margin-top: var(--s-1);
		padding: var(--s-2) var(--s-3);
		border-radius: var(--r-sm);
		border-left: 6px solid var(--jc);
		background: color-mix(in srgb, var(--jc) 11%, var(--sf));
	}
	.cuelabel {
		display: flex;
		align-items: center;
		gap: var(--s-1h);
		font-size: var(--t-sm);
		font-weight: var(--w-bold);
		color: var(--ink);
	}
	.cuelabel :global(svg) {
		color: var(--jc);
	}
	.cue {
		font-size: var(--t-xl);
		font-weight: var(--w-bold);
		line-height: var(--lh-head);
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
		font-weight: var(--w-semi);
	}
	.cue.calm {
		font-size: var(--t-md);
		font-weight: var(--w-semi);
		color: var(--ink2);
		height: 3.4em;
		-webkit-line-clamp: 3;
		line-clamp: 3;
	}
	.cue.sm.calm {
		font-size: var(--t-base);
		height: 2.5em;
	}
	/* The caller has no job on the service: every job's cue, one line each, four lines of room. */
	.allcues {
		display: grid;
		grid-template-rows: repeat(4, 1.6em);
		gap: var(--s-1);
		margin: var(--s-1) 0 0;
		padding: 0;
		list-style: none;
		font-size: var(--t-sm);
	}
	.allcues li {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		min-width: 0;
		white-space: nowrap;
	}
	.allcues .jn {
		display: inline-flex;
		flex: none;
		align-items: center;
		gap: var(--s-1h);
		min-width: 8.5rem;
		font-weight: var(--w-bold);
		color: var(--ink);
	}
	.allcues .jn :global(svg) {
		color: var(--jc);
	}
	.allcues .jt {
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		color: var(--ink2);
	}
	.allcues .none {
		color: var(--ink3);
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
		.allcues {
			grid-template-columns: repeat(2, minmax(0, 1fr));
			grid-template-rows: repeat(2, 1.6em);
		}
	}
	@media (max-width: 719.98px) {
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
		/* A cue is what the person came for: two lines, never cut to an ellipsis, in a fixed room
		   (one row per job on this order) so the page still never moves. */
		.allcues {
			grid-template-rows: repeat(var(--rows, 4), 2.9em);
		}
		.allcues li {
			align-items: flex-start;
			white-space: normal;
		}
		.allcues .jt {
			display: -webkit-box;
			-webkit-box-orient: vertical;
			-webkit-line-clamp: 2;
			line-clamp: 2;
			line-height: var(--lh-snug);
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
