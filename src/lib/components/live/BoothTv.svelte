<script lang="ts">
	// The booth TV (/booth; docs/REFERENCE.md "Booth TV", DESIGN.md "Booth TV"): one screen, no scrolling,
	// read from across the booth. A console face (the CueTile navy, `--face`, in every theme), the
	// run of service as On now (the lead), Next and what follows, the church clock, who is on by
	// first name and job, and the booth lamps as a band along the foot. Nothing here can be
	// pressed: it is a wall screen. Only the Live lamp pulses; lamps and jobs carry words beside
	// their colour; every change honours reduced motion. Patterns (never a copy): broadcast
	// lower-third label bars and tally practice, the "on call now" strip of on-call tools, and a
	// plain clock banner.
	import { serviceName, jobName } from '#lib/catalog.js';
	import { onMount, untrack } from 'svelte';
	import { invalidate } from '$app/navigation';
	import Icon from '../Icon.svelte';
	import StatusLamp from '../ui/StatusLamp.svelte';
	import { cueIn } from './cue-motion.js';
	import { LiveRunClient } from '#lib/live-run-client.svelte.js';
	import { runName } from '#lib/run-name.js';
	import { nextIndex, runItems, secondsSince, type LiveState } from '#lib/live-run.js';
	import { readoutTime } from '#lib/console.js';
	import { churchTime } from '#lib/church-clock.js';
	import { seasonOf } from '#lib/faith/pray-now.js';
	import { sem } from '#lib/semantics.js';
	import { JOB_NAMES } from '#lib/cue-grid.js';
	import type { JobTone } from '#lib/team.js';
	import {
		TV_ARRIVALS_MS,
		TV_REFRESH_MS,
		tvDate,
		type TvCrew,
		type TvOrder
	} from '#lib/booth-tv.js';
	import { currentService, hasStarted } from '#lib/day-services.js';
	import { timeWords } from '#lib/team.js';

	let {
		live,
		crew,
		orders = null,
		counting = false
	}: {
		live: LiveState;
		crew: TvCrew;
		/** The day's orders while live run is shelved; null = the screen follows a called run. */
		orders?: TvOrder[] | null;
		/** Arrivals are being counted today, so each name says whether they are here. */
		counting?: boolean;
	} = $props();

	// svelte-ignore state_referenced_locally
	const lr = new LiveRunClient(live, undefined, undefined, { watchOnly: true });
	$effect(() => {
		const next = live;
		untrack(() => lr.apply(next));
	});

	let now = $state(Date.now());
	onMount(() => {
		const stop = lr.start();
		const tick = setInterval(() => (now = Date.now()), 1000);
		// Crew and lamps while nothing is live; the run reads itself.
		const fresh = setInterval(
			() => void invalidate('rota:data'),
			counting ? TV_ARRIVALS_MS : TV_REFRESH_MS
		);
		return () => {
			stop();
			clearInterval(tick);
			clearInterval(fresh);
		};
	});

	const clock = $derived(churchTime(new Date(now + lr.offset)));
	const run = $derived(lr.state.run);
	const items = $derived(run ? runItems(run.order) : []);
	const isLive = $derived(run?.state === 'live');
	const current = $derived(run && isLive ? items[run.current] : undefined);
	const nextAt = $derived(run ? nextIndex(run.current, run.standby, items.length) : -1);
	const next = $derived(isLive ? items[nextAt] : undefined);
	const later = $derived(isLive ? items.slice(nextAt + 1, nextAt + 4) : []);
	const onItem = $derived(
		run && isLive ? readoutTime(secondsSince(run.itemStartedAt, lr.clock, lr.offset)) : ''
	);
	const progress = $derived(
		run && isLive && items.length ? ((run.current + 1) / items.length) * 100 : 0
	);
	/** What each job does on the item on now: the crew's glance across the room. */
	const cues = $derived(
		run && isLive && current
			? run.order.jobs
					.map((j) => ({ job: j, cue: current.cues[j] ?? '' }))
					.filter((c): c is { job: JobTone; cue: string } => !!c.cue)
			: []
	);
	const lamps = $derived(lr.state.booth);
	const firstLine = (s: string | undefined) => (s ?? '').split('\n')[0];
	const booth = sem('booth');
	// With no run to follow: the service on now or next, its order, and which have started.
	const sheet = $derived(orders && !isLive ? currentService(new Date(now), orders) : null);
	const started = $derived(sheet && crew.date && hasStarted(new Date(now), crew.date, sheet.time));
	const begun = (time: string | null) => !!crew.date && hasStarted(new Date(now), crew.date, time);
	const hereCount = $derived.by(() => {
		const all = crew.services.flatMap((s) => s.crew).filter((m) => m.here !== undefined);
		return { here: all.filter((m) => m.here).length, of: all.length };
	});
	// The church season of the service day, from the church-year code (the same word everywhere).
	const season = $derived(crew.date ? seasonOf(crew.date.slice(0, 10)) : null);
</script>

<div class="tv" data-tour="booth-tv">
	<header class="top">
		<p class="brand">
			<span class="brandmark" aria-hidden="true"><Icon name={booth.icon} size={28} /></span>
			<span class="brandtext">
				<strong>Booth</strong>
				<span>
					{tvDate(crew.date) || 'No service day ahead'}{#if season}<span
							class="season"
							data-season={season.look}
						>
							<span class="sdot" aria-hidden="true"></span>{season.word}
						</span>{/if}
				</span>
			</span>
		</p>
		<div class="state">
			{#if isLive && run}
				<StatusLamp state="live" />
				<span class="statewords">
					<strong>{runName(run)}</strong> called by {run.caller}{#if run.callerAway}, reconnecting{/if}
				</span>
			{:else if orders}
				{#if sheet}
					{#if started}<span class="quietlamp">Started</span>{/if}
					<span class="statewords">
						<strong>{serviceName(sheet.name)}</strong>{#if sheet.time}{' '}{started ? 'from' : 'at'}
							{timeWords(sheet.time)}{/if}
					</span>
				{/if}
			{:else if run?.state === 'ended'}
				<span class="quietlamp">Ended</span>
				<span class="statewords">{runName(run)} has finished</span>
			{:else}
				<span class="quietlamp">Not started</span>
				<span class="statewords">Waiting for a leader to call it</span>
			{/if}
		</div>
		<time class="clock readout" aria-label="Church time {clock.spoken}">
			<span class="hm">{clock.hm}</span><span class="sec">:{clock.s}</span>
			<span class="ampm">{clock.ampm}<small>{clock.zone}</small></span>
		</time>
	</header>

	<main class="body">
		<section class="run" aria-label="Run of service">
			{#if current && run}
				<article class="now">
					<p class="bar">
						<span class="tag">On now</span>
						<span class="count">Item {run.current + 1} of {items.length}</span>
						<span class="onitem readout" aria-label="On this item for {onItem}">{onItem}</span>
					</p>
					{#key run.current}
						<div class="nowbody" in:cueIn>
							<h1 class="nowtitle" aria-live="polite">{current.title}</h1>
							<p class="nowmeta">
								<span>{current.section}</span>{#if firstLine(current.detail)}<span
										class="dot"
										aria-hidden="true"
									>
										·
									</span><span>{firstLine(current.detail)}</span>{/if}
							</p>
						</div>
					{/key}
					{#if cues.length}
						<ul class="cues" aria-label="What each job does now">
							{#each cues as c (c.job)}
								<li style:--job="var(--{c.job})">
									<strong>{JOB_NAMES[c.job]}</strong>
									<span>{c.cue}</span>
								</li>
							{/each}
						</ul>
					{/if}
					<div
						class="track"
						role="progressbar"
						aria-label="Through the service"
						aria-valuemin={0}
						aria-valuemax={items.length}
						aria-valuenow={run.current + 1}
					>
						<span style:width="{progress}%"></span>
					</div>
				</article>
				<article class="next">
					<p class="nexttag">{run.standby !== null ? 'Next, on standby' : 'Next'}</p>
					<p class="nexttitle">{next ? next.title : 'End of the service'}</p>
				</article>
				{#if later.length}
					<ol class="later" aria-label="Then">
						{#each later as item (item.n)}
							<li><span class="n readout">{item.n}</span>{item.title}</li>
						{/each}
					</ol>
				{/if}
			{:else if orders}
				<article class="now idle sheet">
					<p class="bar">
						<span class="tag quiet">Order of service</span>
						{#if sheet}<span class="count">{serviceName(sheet.name)}</span>{/if}
					</p>
					{#if sheet?.items?.length}
						<ol class="items" class:long={sheet.items.length > 24}>
							{#each sheet.items as item, i (item.n)}
								<li>
									{#if item.section !== sheet.items[i - 1]?.section}
										<span class="sec-h">{item.section}</span>
									{/if}
									<span class="row"><span class="n readout">{item.n}</span>{item.title}</span>
								</li>
							{/each}
						</ol>
					{:else}
						<h1 class="nowtitle">{sheet ? 'No order for this service' : 'No service ahead'}</h1>
					{/if}
				</article>
			{:else}
				<article class="now idle">
					<p class="bar"><span class="tag quiet">Run of service</span></p>
					<h1 class="nowtitle">
						{run?.state === 'ended' ? 'The service has finished' : 'Nothing called yet'}
					</h1>
					<p class="nowmeta">
						{run?.state === 'ended'
							? 'The next service shows here once a leader calls it.'
							: 'This screen follows the run once a leader calls the service.'}
					</p>
				</article>
				{#if crew.services.length}
					<ul class="times" aria-label="Services">
						{#each crew.services as s, i (i)}
							<li>
								<span class="readout">{s.time ?? 'Time to come'}</span>
								<strong>{s.title}</strong>
								<span>{s.room}</span>
							</li>
						{/each}
					</ul>
				{/if}
			{/if}
		</section>

		<section class="crew" aria-label="Who is on">
			{#if counting && hereCount.of}
				<p class="arrived">{hereCount.here} of {hereCount.of} jobs have their person here</p>
			{/if}
			{#each crew.services as s, i (i)}
				<div class="svc">
					<h2>
						<span>{s.title}</span>
						<span class="svcmeta readout">
							{s.time ? timeWords(s.time) : ''}{#if begun(s.time)}, started{/if}
						</span>
					</h2>
					<ul>
						{#each s.crew as m, i (m.role + i)}
							{@const j = sem(`job-${m.tone}`)}
							<li style:--job="var(--{m.tone})">
								<span class="jobicon" aria-hidden="true"><Icon name={j.icon} size={22} /></span>
								<span class="role">{jobName(m.role)}</span>
								{#if m.first}
									<span class="who">
										{m.first}
										{#if m.here !== undefined}
											<span class="arr" class:in={m.here}>{m.here ? 'Here' : 'Not yet'}</span>
										{/if}
									</span>
								{:else}
									<span class="who needed">Open</span>
								{/if}
							</li>
						{/each}
					</ul>
				</div>
			{:else}
				<p class="empty">No team on the rota yet.</p>
			{/each}
		</section>
	</main>

	<footer class="foot">
		{#if lamps}
			<ul class="lamps" aria-label="Booth lamps">
				{#each lamps as l (l.key)}
					{@const s = sem(l.sem ?? 'booth')}
					<li class="lamp {l.tone}">
						<span class="lampicon" aria-hidden="true"><Icon name={s.icon} size={24} /></span>
						<span class="lamptext">
							<span class="lamplabel">{l.label}<i class="bulb" aria-hidden="true"></i></span>
							<strong class="lampread">{l.readout}</strong>
							<span class="lampwords">{l.words}</span>
						</span>
					</li>
				{/each}
			</ul>
		{/if}
		{#if lr.offline}
			<p class="offline" role="status">Can't reach the hub just now: showing what it last heard.</p>
		{/if}
	</footer>
</div>

<style>
	.tv {
		--tvink2: color-mix(
			in srgb,
			var(--faceink) 76%,
			transparent
		); /* raw-ok: TV secondary ink on the face */
		--tvink3: color-mix(
			in srgb,
			var(--faceink) 62%,
			transparent
		); /* raw-ok: TV quiet ink on the face */
		--tvline: color-mix(
			in srgb,
			var(--faceink) 14%,
			transparent
		); /* raw-ok: TV hairline on the face */
		--tvraise: color-mix(
			in srgb,
			var(--faceink) 6%,
			var(--face)
		); /* raw-ok: a raised panel on the face */
		position: fixed;
		inset: 0;
		display: grid;
		grid-template-rows: auto minmax(0, 1fr) auto;
		gap: var(--s-6);
		padding: var(--s-8) var(--s-10);
		background: var(--face);
		color: var(--faceink);
		overflow: hidden;
		font-family: var(--sans);
	}

	/* Header: the day, the run's state, the clock. */
	.top {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr) auto;
		align-items: center;
		gap: var(--s-8);
		padding-bottom: var(--s-5);
		border-bottom: var(--ring-w-1) solid var(--tvline);
	}
	.brand {
		display: flex;
		align-items: center;
		gap: var(--s-4);
		margin: 0;
	}
	.brandmark {
		display: grid;
		place-items: center;
		width: var(--s-16);
		height: var(--s-16);
		border-radius: var(--r-lg);
		background: var(--tvraise);
		box-shadow: inset 0 0 0 var(--ring-w-1) var(--tvline);
	}
	.brandtext {
		display: grid;
		gap: var(--s-1);
		line-height: var(--lh-head);
	}
	.brandtext strong {
		font-size: var(--t-tv-md);
		font-weight: var(--w-bold);
		letter-spacing: var(--track-caps);
		text-transform: uppercase;
	}
	.brandtext span {
		font-size: var(--t-tv-sm);
		color: var(--tvink2);
	}
	/* The church season, a word beside its accent, on the date's own line: no extra height. */
	.brandtext .season {
		display: inline-flex;
		align-items: center;
		gap: var(--s-2);
		margin-inline-start: var(--s-4);
		font-size: inherit;
	}
	.brandtext .sdot {
		width: var(--s-3);
		height: var(--s-3);
		border-radius: var(--r-pill);
		background: var(--season-mark, var(--tvink2));
	}
	.state {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: var(--s-4);
		min-width: 0;
		font-size: var(--t-tv-md);
	}
	.state :global(.lamp) {
		font-size: var(--t-tv-sm);
		min-height: var(--s-10);
		padding-inline: var(--s-4);
	}
	.statewords {
		color: var(--tvink2);
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.statewords strong {
		color: var(--faceink);
	}
	.quietlamp {
		display: inline-flex;
		align-items: center;
		min-height: var(--s-10);
		padding: 0 var(--s-4);
		border-radius: var(--r-xs);
		box-shadow: inset 0 0 0 var(--ring-w-2) var(--tvline);
		font-size: var(--t-tv-sm);
		font-weight: var(--w-bold);
		color: var(--tvink2);
	}
	.clock {
		display: flex;
		align-items: baseline;
		gap: 0;
		font-family: var(--font-num, var(--mono));
		line-height: var(--lh-none);
		font-variant-numeric: tabular-nums;
	}
	.hm {
		font-size: var(--t-tv-xl);
		font-weight: var(--w-bold);
	}
	.sec {
		font-size: var(--t-tv-md);
		color: var(--tvink2);
		min-width: 2ch;
	}
	.ampm {
		margin-left: var(--s-2);
		display: grid;
		gap: var(--s-1);
		font-size: var(--t-tv-sm);
		font-weight: var(--w-bold);
		color: var(--tvink2);
	}
	.ampm small {
		font-size: var(--t-tv-sm);
		font-weight: var(--w-medium);
		color: var(--tvink3);
	}

	/* Body: the run (the lead) and the crew. */
	.body {
		display: grid;
		grid-template-columns: minmax(0, 1.7fr) minmax(0, 1fr);
		gap: var(--s-8);
		min-height: 0;
	}
	.run {
		display: grid;
		grid-template-rows: auto auto minmax(0, 1fr);
		gap: var(--s-5);
		align-content: start;
		min-height: 0;
	}
	.now {
		display: grid;
		gap: var(--s-4);
		padding: var(--s-6) var(--s-8) var(--s-8);
		border-radius: var(--r-xl);
		background: var(--tvraise);
		box-shadow: inset 0 0 0 var(--ring-w-2) var(--faceink);
	}
	.now.idle {
		box-shadow: inset 0 0 0 var(--ring-w-1) var(--tvline);
	}
	.bar {
		display: flex;
		align-items: center;
		gap: var(--s-5);
		margin: 0;
		font-size: var(--t-tv-sm);
		font-weight: var(--w-bold);
	}
	.tag {
		padding: var(--s-1h) var(--s-4);
		border-radius: var(--r-xs);
		background: var(--faceink);
		color: var(--face);
		letter-spacing: var(--track-caps);
		text-transform: uppercase;
	}
	.tag.quiet {
		background: transparent;
		color: var(--tvink2);
		padding-inline: 0;
	}
	.count {
		color: var(--tvink2);
	}
	.onitem {
		margin-left: auto;
		font-family: var(--font-num, var(--mono));
		font-size: var(--t-tv-md);
		font-variant-numeric: tabular-nums;
	}
	.nowbody {
		display: grid;
		gap: var(--s-2);
	}
	.nowtitle {
		margin: 0;
		font-size: var(--t-tv-hero);
		font-weight: var(--w-bold);
		line-height: var(--lh-tight);
		letter-spacing: var(--track-tight);
		display: -webkit-box;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		overflow: hidden;
	}
	.nowmeta {
		margin: 0;
		font-size: var(--t-tv-md);
		color: var(--tvink2);
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.cues {
		list-style: none;
		margin: var(--s-2) 0 0;
		padding: 0;
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: var(--s-3);
	}
	.cues li {
		display: grid;
		gap: var(--s-h);
		min-width: 0;
		padding: var(--s-2) var(--s-4);
		border-radius: var(--r-sm);
		background: var(--tvraise);
		box-shadow: inset var(--ring-w-6) 0 0 var(--job); /* raw-ok: the job colour as an edge, like the crew rows */
	}
	.cues strong {
		font-size: var(--t-tv-sm);
		color: var(--tvink2);
		letter-spacing: var(--track-caps);
		text-transform: uppercase;
	}
	.cues span {
		font-size: var(--t-tv-md);
		font-weight: var(--w-semi);
		line-height: var(--lh-tight);
		display: -webkit-box;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		overflow: hidden;
	}
	.track {
		height: var(--s-2);
		border-radius: var(--r-hair);
		background: var(--tvline);
		overflow: hidden;
	}
	.track span {
		display: block;
		height: 100%;
		background: var(--faceink);
		transition: width var(--dur-3) var(--ease-out);
	}
	.next {
		display: grid;
		gap: var(--s-1h);
		padding: var(--s-5) var(--s-8);
		border-radius: var(--r-xl);
		border: var(--ring-w-2) dashed var(--tvink3);
	}
	.nexttag {
		margin: 0;
		font-size: var(--t-tv-sm);
		font-weight: var(--w-bold);
		color: var(--tvink2);
		letter-spacing: var(--track-caps);
		text-transform: uppercase;
	}
	.nexttitle {
		margin: 0;
		font-size: var(--t-tv-xl);
		font-weight: var(--w-bold);
		line-height: var(--lh-tight);
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.later,
	.times {
		list-style: none;
		margin: 0;
		padding: 0 var(--s-8);
		display: grid;
		gap: var(--s-3);
		align-content: start;
		overflow: hidden;
		font-size: var(--t-tv-md);
		color: var(--tvink2);
	}
	.later li {
		display: flex;
		align-items: baseline;
		gap: var(--s-4);
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.n {
		min-width: 2.5ch; /* raw-ok: room for a two-digit item number */
		font-family: var(--font-num, var(--mono));
		color: var(--tvink3);
		text-align: right;
	}
	.times {
		font-size: var(--t-tv-lg);
		gap: var(--s-5);
	}
	.times li {
		display: grid;
		grid-template-columns: 6ch minmax(0, auto) 1fr; /* raw-ok: a fixed column for times */
		gap: var(--s-6);
		align-items: baseline;
		padding-block: var(--s-3);
		border-bottom: var(--ring-w-1) solid var(--tvline);
	}
	.times strong {
		color: var(--faceink);
	}

	/* While live run is shelved: the order, in columns, read from across the room. */
	.sheet {
		min-height: 0;
		overflow: hidden;
	}
	.items {
		list-style: none;
		margin: 0;
		padding: 0;
		columns: 2;
		column-gap: var(--s-8);
		font-size: var(--t-tv-md);
		line-height: var(--lh-tight);
	}
	.items.long {
		columns: 3;
		font-size: var(--t-tv-sm);
	}
	.items li {
		break-inside: avoid;
		padding-block: var(--s-1h);
	}
	.items .row {
		display: flex;
		align-items: baseline;
		gap: var(--s-4);
	}
	.sec-h {
		display: block;
		padding-block: var(--s-2) var(--s-1);
		font-size: var(--t-tv-sm);
		font-weight: var(--w-bold);
		letter-spacing: var(--track-caps);
		text-transform: uppercase;
		color: var(--tvink2);
	}
	.arrived {
		margin: 0;
		font-size: var(--t-tv-sm);
		color: var(--tvink2);
	}
	.arr {
		margin-left: var(--s-3);
		font-size: var(--t-tv-sm);
		font-weight: var(--w-medium);
		color: var(--tvink2);
	}
	.arr.in {
		font-weight: var(--w-bold);
		color: var(--faceink);
	}

	/* The crew: who is on, by first name and job. */
	.crew {
		display: grid;
		gap: var(--s-6);
		align-content: start;
		min-height: 0;
		overflow: hidden;
	}
	.svc h2 {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: var(--s-4);
		margin: 0 0 var(--s-3);
		font-size: var(--t-tv-md);
		font-weight: var(--w-bold);
	}
	.svcmeta {
		font-family: var(--font-num, var(--mono));
		font-size: var(--t-tv-sm);
		color: var(--tvink2);
	}
	.svc ul {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: var(--s-2);
	}
	.svc li {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr) auto;
		align-items: center;
		gap: var(--s-4);
		padding: var(--s-3) var(--s-4) var(--s-3) var(--s-3);
		border-radius: var(--r-sm);
		background: var(--tvraise);
		box-shadow: inset var(--ring-w-6) 0 0 var(--job); /* raw-ok: the job colour as an edge, like the cue tiles */
		font-size: var(--t-tv-md);
	}
	.jobicon {
		display: grid;
		place-items: center;
		width: var(--s-10);
		height: var(--s-10);
		margin-left: var(--s-2);
		border-radius: var(--r-xs);
		background: var(--job);
		color: var(--kink);
	}
	.role {
		color: var(--tvink2);
		font-size: var(--t-tv-sm);
		font-weight: var(--w-semi);
	}
	.who {
		font-weight: var(--w-bold);
		white-space: nowrap;
	}
	.who.needed {
		padding: var(--s-1) var(--s-3);
		border-radius: var(--r-xs);
		border: var(--ring-w-2) dashed var(--tvink2);
		color: var(--faceink);
		font-size: var(--t-tv-sm);
	}
	.dot {
		margin-inline: var(--s-3);
		color: var(--tvink3);
	}
	.empty {
		margin: 0;
		font-size: var(--t-tv-md);
		color: var(--tvink2);
	}

	/* Foot: the booth lamps, a word beside every bulb. */
	.foot {
		display: grid;
		gap: var(--s-3);
	}
	.lamps {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		grid-auto-flow: column;
		grid-auto-columns: minmax(0, 1fr);
		gap: var(--s-5);
	}
	.lamp {
		display: flex;
		align-items: center;
		gap: var(--s-4);
		min-width: 0;
		padding: var(--s-4) var(--s-5);
		border-radius: var(--r-lg);
		background: var(--tvraise);
		box-shadow: inset 0 0 0 var(--ring-w-1) var(--tvline);
	}
	.lampicon {
		display: grid;
		place-items: center;
		flex: none;
		width: var(--s-12);
		height: var(--s-12);
		border-radius: var(--r-sm);
		box-shadow: inset 0 0 0 var(--ring-w-1) var(--tvline);
		color: var(--tvink2);
	}
	.lamptext {
		display: grid;
		gap: var(--s-h);
		min-width: 0;
	}
	.lamplabel {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		font-size: var(--t-tv-sm);
		font-weight: var(--w-bold);
		color: var(--tvink2);
	}
	.bulb {
		width: var(--s-4);
		height: var(--s-4);
		border-radius: var(--r-hair);
		box-shadow: inset 0 0 0 var(--ring-w-2) var(--tvink3);
	}
	.ok .bulb {
		background: var(--ok);
		box-shadow: none;
	}
	.warn .bulb {
		background: var(--warn);
		box-shadow: none;
	}
	.warn {
		box-shadow: inset 0 0 0 var(--ring-w-2) var(--warn);
	}
	.lampread {
		font-size: var(--t-tv-lg);
		line-height: var(--lh-tight);
	}
	.lampwords {
		font-size: var(--t-tv-sm);
		color: var(--tvink2);
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.offline {
		margin: 0;
		font-size: var(--t-tv-sm);
		color: var(--tvink2);
	}

	/* A smaller screen (720p): the crew packs tighter so every job still fits. */
	@media (max-height: 900px) {
		/* raw-ok: a height query for TVs, no height token */
		.tv {
			gap: var(--s-4);
			padding: var(--s-5) var(--s-8);
		}
		.crew {
			gap: var(--s-3);
		}
		.svc h2 {
			margin-bottom: var(--s-2);
		}
		.svc ul {
			gap: var(--s-1h);
		}
		.svc li {
			padding-block: var(--s-1h);
		}
		.cues {
			display: none;
		}
		.jobicon {
			width: var(--s-8);
			height: var(--s-8);
		}
		.lamp {
			padding-block: var(--s-3);
		}
	}

	/* The booth tablet held upright, or a phone: one column that scrolls. */
	@media (max-width: 1023.98px) {
		.tv {
			display: flex;
			flex-direction: column;
			overflow-y: auto;
			padding: var(--s-5);
			gap: var(--s-4);
		}
		.top {
			grid-template-columns: minmax(0, 1fr) auto;
			gap: var(--s-3);
		}
		.state {
			grid-column: 1 / -1;
			grid-row: 2;
			justify-content: flex-start;
		}
		.statewords {
			white-space: normal;
		}
		.body {
			grid-template-columns: minmax(0, 1fr);
			flex: none;
		}
		.items,
		.items.long {
			columns: 1;
		}
		.crew,
		.sheet {
			overflow: visible;
		}
		.lamps {
			grid-auto-flow: row;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.track span {
			transition: none;
		}
	}
</style>
