<script lang="ts">
	// Watch: the live player while a service is on (or starts within 45 minutes), with a lit
	// "Live now" lamp; the rest of the week a clear off-air stage instead of the player's empty
	// "no live streams" box: when the next service is, the past services and a way to open the
	// player anyway. The clock is the church's (service-status.ts), so the words say "should be
	// on air": the page cannot see the stream itself. The player address is the Hub setting
	// `liveEmbedUrl`. After the catalogue's agenda countdown card. DESIGN.md "Recruiting blocks".
	//
	// Broadcast page (step 8 of the public lift, 2026-12-12): when Subsplash's recent services are
	// on (`feed`, the 5-minute pull), the stage is the big screen with the recent services as a
	// selector in a rail beside it (under it on a phone). The screen shows the live player while a
	// service is on, otherwise the picked service's own picture; a pick swaps it, a link under it
	// opens the service on Subsplash, and nothing plays by itself. Without script the selector is
	// a list of links. With no feed it is the off-air panel it always was. Patterns (searched
	// 2026-12-12): Mario Roudil's big player with its panel beside it, Ciel Rose's numbered
	// timeline under the video, Ponder and EverWonder's list with one row lit. The block is
	// `data-no-reveal`: the stage is the first thing on the page and is never held back for an
	// entrance (the fault of 2026-12-11, motion-safety.ts).
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import type { LiveStageBlock } from '#lib/blocks/types.js';
	import Icon from '#lib/components/Icon.svelte';
	import StreamProblem from '#lib/components/public/StreamProblem.svelte';
	import Button from '#lib/components/ui/Button.svelte';
	import StatusLamp from '#lib/components/ui/StatusLamp.svelte';
	import { liveEmbedUrl, thisSunday } from '#lib/content/hub.js';
	import { inWords, serviceMinutes, serviceStatus } from '#lib/service-status.js';
	import { inStreamWindow } from '#lib/stream-problem.js';
	import { SERMONS_MAX, type SubsplashLive } from '#lib/subsplash.js';
	import { withAmPm } from '#lib/team.js';

	let { block, feed }: { block: LiveStageBlock; feed?: SubsplashLive } = $props();

	const day = $derived(page.data.sunday ?? thisSunday);
	const src = $derived(page.data.settings?.liveEmbedUrl ?? liveEmbedUrl);

	let now = $state(new Date());
	let forced = $state(false);
	let wrap = $state<HTMLElement>();
	// Focus moves to the section before the button goes, so it is never lost with the button.
	function openAnyway() {
		wrap?.focus();
		forced = true;
	}
	// The selector is links until script runs, then buttons that swap the screen.
	let hydrated = $state(false);
	let picked = $state<number | null>(null);
	onMount(() => {
		hydrated = true;
		now = new Date();
		const t = setInterval(() => (now = new Date()), 30_000);
		return () => clearInterval(t);
	});

	const status = $derived(serviceStatus(now, day));
	const on = $derived(inStreamWindow(now, day));
	const live = $derived(!!src && (on || forced));
	const recent = $derived(feed?.sermons.slice(0, SERMONS_MAX) ?? []);
	// Picking a recent service puts it on the screen in place of the live player.
	const showPlayer = $derived(live && picked === null);
	const cur = $derived(recent[picked ?? 0]);
	const dayWords = (iso: string, weekday = true) =>
		new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-US', {
			timeZone: 'UTC',
			...(weekday ? { weekday: 'long' as const } : {}),
			month: 'long',
			day: 'numeric'
		});
	const shortDay = (iso: string) =>
		new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-US', {
			timeZone: 'UTC',
			month: 'short',
			day: 'numeric'
		});
	const ordered = $derived(
		[...day.services].sort((a, b) => serviceMinutes(a.time) - serviceMinutes(b.time))
	);
	const nextWhen = $derived.by(() => {
		if (status.state === 'next' && status.service)
			return `Today at ${withAmPm(status.service.time)}, in ${inWords(status.minutes)}`;
		if (status.state === 'off' && status.service && status.days > 0) {
			const when = status.days === 1 ? 'Tomorrow' : `Sunday, ${day.date}`;
			return `${when} at ${withAmPm(status.service.time)}`;
		}
		return null;
	});
	const liveLine = $derived(
		status.state === 'live' && status.service
			? `${status.service.name} started at ${withAmPm(status.service.time)}. It should be on air now.`
			: status.state === 'next' && status.service
				? `${status.service.name} starts in ${inWords(status.minutes)}. The player is ready.`
				: ''
	);
	const [main, ...rest] = $derived(block.buttons);
</script>

{#snippet bar()}
	<div class="bar" role="status">
		{#if showPlayer && on}
			<StatusLamp
				state={status.state === 'live' ? 'live' : 'next'}
				label={status.state === 'live' ? block.liveTitle : 'Starting soon'}
			/>
			<span class="bar-line">{liveLine}</span>
		{:else if showPlayer}
			<StatusLamp state="off" />
			<span class="bar-line">No service is on right now, so the player may show a countdown.</span>
		{:else}
			<StatusLamp state={on ? status.state : 'off'} label={on ? undefined : 'Off air'} />
			<span class="bar-line">
				{on ? liveLine : 'Showing a recent service. It plays on Subsplash.'}
			</span>
		{/if}
	</div>
{/snippet}

<section
	class="stage-wrap"
	id={block.id}
	aria-label="Live stream"
	tabindex="-1"
	data-no-reveal
	bind:this={wrap}
>
	{#if recent.length}
		<div class="deck">
			<div class="main">
				{@render bar()}
				<div class="screen" class:playing={showPlayer}>
					{#if showPlayer}
						<iframe
							{src}
							title="Crestview live stream"
							allow="autoplay; encrypted-media; picture-in-picture; fullscreen; clipboard-read; clipboard-write"
							referrerpolicy="strict-origin-when-cross-origin"
							allowfullscreen
						></iframe>
					{:else}
						<a class="poster" href={cur.href} aria-label="Watch {cur.title} on Subsplash">
							{#if cur.thumb}
								{#key cur.id}
									<img src={cur.thumb} alt="" decoding="async" />
								{/key}
							{/if}
							<span class="play" aria-hidden="true"><Icon name="play" size={30} /></span>
						</a>
					{/if}
				</div>
				{#if !showPlayer}
					<div class="cap">
						<div class="cap-words">
							<time class="cap-date" datetime={cur.date}>{dayWords(cur.date)}</time>
							<p class="cap-title">{cur.title}</p>
						</div>
						<div class="cap-act pub-on-stage">
							<Button href={cur.href} icon="play">Watch on Subsplash</Button>
							{#if live && picked !== null}
								<Button variant="secondary" onclick={() => (picked = null)}>
									Back to the live player
								</Button>
							{/if}
						</div>
					</div>
				{/if}
				<div class="when">
					<p class="next">
						<span class="next-label">{nextWhen ? 'Next service' : 'Today'}</span>
						<span class="next-when">{nextWhen ?? 'The services have finished'}</span>
					</p>
					{#if ordered.length}
						<ul class="times" role="list">
							{#each ordered as sv (sv.name)}
								<li><strong>{sv.name}</strong><span>{withAmPm(sv.time)}</span></li>
							{/each}
						</ul>
					{/if}
					{#if nextWhen}
						<a class="cal" href="/this-sunday.ics" download>
							<Icon name="calendar" size={18} />Add to calendar
						</a>
					{/if}
				</div>
			</div>

			<aside class="rail" aria-label="Recent services">
				<div class="recent">
					<h2 id="{block.id}-recent" class="recent-h">{block.recentTitle || 'Recent services'}</h2>
					{#if block.recentText}<p class="recent-text">{block.recentText}</p>{/if}
					<ol class="picks" aria-labelledby="{block.id}-recent">
						{#if live && hydrated}
							<li>
								<button
									type="button"
									class="pick"
									class:on={picked === null}
									aria-pressed={picked === null}
									onclick={() => (picked = null)}
								>
									<span class="pnum" aria-hidden="true">Live</span>
									<span class="ptext"><span class="ptitle">The live player</span></span>
								</button>
							</li>
						{/if}
						{#each recent as sv, i (sv.id)}
							<li>
								{#if hydrated}
									<button
										type="button"
										class="pick"
										class:on={picked === i || (picked === null && !live && i === 0)}
										aria-pressed={picked === i || (picked === null && !live && i === 0)}
										onclick={() => (picked = i)}
									>
										{@render pickBody(sv, i)}
									</button>
								{:else}
									<a class="pick" class:on={i === 0 && !live} href={sv.href}>
										{@render pickBody(sv, i)}
									</a>
								{/if}
							</li>
						{/each}
					</ol>
					<p class="more pub-on-stage">
						{#each block.buttons as l (l.href)}
							<a class="more-link" href={l.href}>{l.label}<Icon name="arrow-right" size={16} /></a>
						{/each}
					</p>
				</div>
			</aside>
		</div>
	{:else if showPlayer}
		<div class="bar" role="status">
			{#if on}
				<StatusLamp
					state={status.state === 'live' ? 'live' : 'next'}
					label={status.state === 'live' ? block.liveTitle : 'Starting soon'}
				/>
				<span class="bar-line">{liveLine}</span>
			{:else}
				<StatusLamp state="off" />
				<span class="bar-line">
					No service is on right now, so the player may show a countdown.
				</span>
			{/if}
		</div>
		<div class="player">
			<iframe
				{src}
				title="Crestview live stream"
				allow="autoplay; encrypted-media; picture-in-picture; fullscreen; clipboard-read; clipboard-write"
				referrerpolicy="strict-origin-when-cross-origin"
				allowfullscreen
			></iframe>
		</div>
	{:else}
		<div class="off">
			<div class="off-main">
				<div class="off-top">
					<StatusLamp state="off" />
				</div>
				<h2 class="off-title">{block.offTitle}</h2>
				<p class="off-text">{block.offText}</p>
				<div class="off-act pub-on-stage">
					{#if main}
						<Button href={main.href} icon="play">{main.label}</Button>
					{/if}
					{#each rest as l (l.href)}
						<Button href={l.href} variant="secondary">{l.label}</Button>
					{/each}
				</div>
				{#if src}
					<button type="button" class="anyway" onclick={openAnyway}>
						Open the player anyway <Icon name="arrow-right" size={16} />
					</button>
				{/if}
			</div>
			<div class="off-next">
				<p class="next">
					<span class="next-label">{nextWhen ? 'Next service' : 'Today'}</span>
					<span class="next-when">{nextWhen ?? 'The services have finished'}</span>
				</p>
				{#if ordered.length}
					<ul class="times" role="list">
						{#each ordered as s (s.name)}
							<li><strong>{s.name}</strong><span>{withAmPm(s.time)}</span></li>
						{/each}
					</ul>
				{/if}
				{#if nextWhen}
					<a class="cal" href="/this-sunday.ics" download>
						<Icon name="calendar" size={18} />Add to calendar
					</a>
				{/if}
			</div>
		</div>
	{/if}
	{#if hydrated && on}<StreamProblem />{/if}
	{#if block.note}<p class="note">{block.note}</p>{/if}
</section>

{#snippet pickBody(sv: { title: string; date: string; thumb: string | null }, i: number)}
	<span class="pnum" aria-hidden="true">{String(i + 1).padStart(2, '0')}</span>
	<span class="pthumb" aria-hidden="true">
		{#if sv.thumb}<img src={sv.thumb} alt="" loading="lazy" decoding="async" />{/if}
	</span>
	<span class="ptext">
		<span class="pdate">{shortDay(sv.date)}</span>
		<span class="ptitle">{sv.title}</span>
	</span>
{/snippet}

<style>
	.stage-wrap:focus {
		outline: none;
	}
	.stage-wrap {
		display: grid;
		gap: var(--pub-stack-1);
		min-width: 0;
		scroll-margin-top: var(--pub-anchor);
	}
	.bar {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-3);
	}
	.bar-line {
		color: var(--pub-quiet);
		line-height: var(--lh-body);
	}
	.player {
		position: relative;
		width: 100%;
		aspect-ratio: 16 / 9;
		border-radius: var(--r-xl);
		overflow: hidden;
		background: var(--pub-stage);
		box-shadow: var(--e-2);
	}
	iframe {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		border: 0;
	}
	/* Off air: a dark stage the size of the player from 768px, so the page keeps its shape. */
	/* Polish pass (2026-12-05): two parts. The words and the two things to do on the left; on the
	   right the answer to "when is it on?", a lighter navy card with the next service set large,
	   each service on a ruled row (name left, time right) and "Add to calendar". The right half
	   of the stage used to be empty, and five controls shared one row. */
	.off {
		display: grid;
		align-content: center;
		align-items: center;
		gap: var(--pub-stack-2);
		/* A big inset panel, like the closing band, panel inset outside. Round 2: the tighter
		   section padding, so the off-air words are in the first screen under the compact hero. */
		padding: var(--pub-section-tight) var(--pub-panel-pad);
		border-radius: var(--r-xl);
		background: var(--pub-stage);
		color: var(--pub-on-stage);
		min-width: 0;
	}
	@media (max-width: 1279.98px) {
		.off,
		.player {
			margin-inline: calc(var(--pub-panel-inset) - var(--pub-gutter));
		}
	}
	@media (min-width: 720px) {
		.off {
			min-height: min(46vw, 34rem);
		}
	}
	.off-title {
		margin: 0;
		font-size: var(--pub-display-2);
		font-weight: var(--w-bold);
		line-height: var(--lh-tight);
		letter-spacing: var(--track-tight);
	}
	.off-main {
		display: grid;
		gap: var(--s-4);
		justify-items: start;
		min-width: 0;
	}
	.off-next {
		display: grid;
		gap: var(--s-4);
		justify-items: start;
		padding: var(--pub-card-pad);
		border-radius: var(--r-lg);
		background: color-mix(in srgb, var(--pub-stage) 86%, var(--pub-on-stage));
		min-width: 0;
	}
	/* One column: the card with the next service comes straight after the title, before the
	   words and the buttons, so "when is it on?" is answered on a phone's first screen. */
	@media (max-width: 1023.98px) {
		.off {
			gap: var(--s-4);
			justify-items: start;
		}
		.off-main {
			display: contents;
		}
		.off-next {
			order: 1;
			justify-self: stretch;
		}
		.off-text,
		.off-act,
		.anyway {
			order: 2;
		}
	}
	@media (min-width: 1024px) {
		.off {
			grid-template-columns: minmax(0, 7fr) minmax(0, 5fr);
			gap: var(--pub-stack-3);
		}
	}
	.next {
		display: grid;
		gap: var(--s-1);
		margin: 0;
	}
	.next-label {
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		color: var(--pub-quiet-on-stage);
	}
	.next-when {
		font-size: var(--t-2xl);
		font-weight: var(--w-semi);
		line-height: var(--lh-head);
		letter-spacing: var(--track-tight);
		text-wrap: balance;
	}
	.times {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		justify-self: stretch;
		color: var(--pub-quiet-on-stage);
	}
	.times li {
		display: flex;
		justify-content: space-between;
		gap: var(--s-4);
		padding-block: var(--s-3);
		border-top: 1px solid color-mix(in srgb, var(--pub-on-stage) 18%, transparent);
		font-variant-numeric: tabular-nums;
	}
	.times strong {
		color: var(--pub-on-stage);
		font-weight: var(--w-semi);
	}
	.off-text {
		margin: 0;
		max-width: 34em;
		line-height: var(--lh-body);
		color: var(--pub-quiet-on-stage);
	}
	.off-act {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-3);
		padding-top: var(--s-2);
	}
	/* The navy stage's button colours come from .pub-on-stage (app.css), in both themes. */
	.anyway {
		display: inline-flex;
		align-items: center;
		gap: var(--s-1);
		min-height: var(--tap);
		padding: 0 var(--s-2);
		border: 0;
		background: none;
		color: var(--pub-on-stage);
		font: inherit;
		font-weight: var(--w-semi);
		text-decoration: underline;
		text-underline-offset: 3px;
		cursor: pointer;
	}
	/* Keep the next service: the same calendar file as home's "On the day". */
	.cal {
		display: inline-flex;
		align-items: center;
		gap: var(--s-2);
		min-height: var(--tap);
		padding: 0 var(--s-4);
		border-radius: var(--r-pill);
		box-shadow: inset 0 0 0 var(--ring-w-1) color-mix(in srgb, var(--pub-on-stage) 40%, transparent);
		color: var(--pub-on-stage);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		text-decoration: none;
	}
	.cal:focus-visible,
	.anyway:focus-visible {
		outline: 3px solid var(--pub-on-stage);
		outline-offset: 2px;
	}
	.note {
		margin: 0;
		max-width: 34rem;
		font-size: var(--t-sm);
		line-height: var(--lh-body);
		color: var(--pub-quiet);
	}

	/* The broadcast deck: one navy panel, the screen large on the left and the rail (when is it
	   on, then the recent services) on the right from 1024px; the rail goes under the screen on a
	   phone. The screen is the 16:9 frame the player used to be, so the page keeps its shape
	   whether the live player or a recent service is on it. */
	.deck {
		display: grid;
		gap: var(--pub-stack-2);
		padding: var(--pub-card-pad);
		border-radius: var(--r-xl);
		background: var(--pub-stage);
		color: var(--pub-on-stage);
		min-width: 0;
	}
	@media (max-width: 1279.98px) {
		.deck {
			margin-inline: calc(var(--pub-panel-inset) - var(--pub-gutter));
		}
	}
	@media (min-width: 1024px) {
		.deck {
			grid-template-columns: minmax(0, 8fr) minmax(0, 4fr);
			gap: var(--pub-stack-3);
			align-items: start;
		}
	}
	.main {
		display: grid;
		gap: var(--s-3);
		min-width: 0;
	}
	.deck .bar-line {
		color: var(--pub-quiet-on-stage);
	}
	.screen {
		position: relative;
		width: 100%;
		aspect-ratio: 16 / 9;
		border-radius: var(--r-lg);
		overflow: hidden;
		background: color-mix(in srgb, var(--pub-on-stage) 8%, var(--pub-stage));
	}
	.poster {
		position: absolute;
		inset: 0;
		display: block;
		color: var(--pub-on-stage);
	}
	.poster img {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: cover;
		animation: stage-in var(--dur-3) var(--ease-out);
	}
	.poster:focus-visible {
		outline: 3px solid var(--pub-on-stage);
		outline-offset: -6px;
	}
	.play {
		position: absolute;
		left: var(--s-5);
		bottom: var(--s-5);
		display: grid;
		place-items: center;
		width: 64px;
		height: 64px;
		border-radius: var(--r-pill);
		background: var(--pub-on-stage);
		color: var(--pub-stage);
		transition: transform var(--dur-2) var(--ease-spring);
	}
	@media (hover: hover) {
		.poster:hover .play {
			transform: scale(1.08);
		}
	}
	@keyframes stage-in {
		from {
			opacity: 0;
		}
	}
	.cap {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-3) var(--s-5);
	}
	.cap-words {
		display: grid;
		gap: var(--s-1);
		min-width: 0;
	}
	.cap-date {
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		color: var(--pub-quiet-on-stage);
	}
	.cap-title {
		margin: 0;
		font-size: var(--t-xl);
		font-weight: var(--w-semi);
		line-height: var(--lh-head);
		letter-spacing: var(--track-tight);
		text-wrap: balance;
	}
	.cap-act {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-3);
	}
	.rail {
		display: grid;
		gap: var(--pub-stack-1);
		min-width: 0;
	}
	.when {
		display: grid;
		gap: var(--s-3);
		justify-items: start;
		padding: var(--pub-card-pad);
		border-radius: var(--r-lg);
		background: color-mix(in srgb, var(--pub-stage) 86%, var(--pub-on-stage));
	}
	/* Wide: when is it on at the left, the two services as ruled rows at the right. */
	@media (min-width: 720px) {
		.when {
			grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
			grid-template-areas: 'next times' 'cal times';
			align-items: start;
			column-gap: var(--pub-stack-2);
		}
		.when .next {
			grid-area: next;
		}
		.when .times {
			grid-area: times;
			align-self: center;
		}
		.when .cal {
			grid-area: cal;
		}
	}
	.recent {
		display: grid;
		gap: var(--s-3);
		min-width: 0;
	}
	.recent-h {
		margin: 0;
		font-size: var(--t-lg);
		font-weight: var(--w-semi);
		letter-spacing: var(--track-head);
	}
	.recent-text {
		margin: 0;
		font-size: var(--t-sm);
		color: var(--pub-quiet-on-stage);
	}
	.picks {
		list-style: none;
		margin: 0;
		padding: 0;
		border-bottom: 1px solid color-mix(in srgb, var(--pub-on-stage) 18%, transparent);
	}
	.picks > li {
		border-top: 1px solid color-mix(in srgb, var(--pub-on-stage) 18%, transparent);
	}
	.pick {
		position: relative;
		display: grid;
		grid-template-columns: 2.25ch 88px minmax(0, 1fr);
		align-items: center;
		gap: var(--s-3);
		width: 100%;
		min-height: var(--tap);
		padding: var(--s-3) var(--s-2);
		border: 0;
		background: none;
		color: var(--pub-on-stage);
		font: inherit;
		text-align: left;
		text-decoration: none;
		cursor: pointer;
	}
	.pick::before {
		content: '';
		position: absolute;
		inset-block: var(--s-2);
		left: 0;
		width: 4px;
		border-radius: var(--r-pill);
		background: var(--pub-on-stage);
		opacity: 0;
		transition: opacity var(--dur-2) var(--ease-out);
	}
	.pick.on::before {
		opacity: 1;
	}
	.pick.on {
		background: color-mix(in srgb, var(--pub-on-stage) 10%, transparent);
	}
	.pick:focus-visible {
		outline: 3px solid var(--pub-on-stage);
		outline-offset: -3px;
	}
	.pnum {
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		font-variant-numeric: tabular-nums;
		color: var(--pub-quiet-on-stage);
	}
	.pthumb {
		display: block;
		aspect-ratio: 16 / 10;
		overflow: hidden;
		border-radius: var(--r-xs);
		background: color-mix(in srgb, var(--pub-on-stage) 8%, var(--pub-stage));
	}
	.pthumb img {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: cover;
	}
	.ptext {
		display: grid;
		gap: var(--s-h);
		min-width: 0;
	}
	.pdate {
		font-size: var(--t-sm);
		color: var(--pub-quiet-on-stage);
	}
	.ptitle {
		font-weight: var(--w-semi);
		line-height: var(--lh-head);
		text-wrap: balance;
	}
	.more {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-1) var(--s-5);
		margin: 0;
	}
	.more-link {
		display: inline-flex;
		align-items: center;
		gap: var(--s-1);
		min-height: var(--tap);
		color: var(--pub-on-stage);
		font-weight: var(--w-semi);
		text-decoration: underline;
		text-underline-offset: 3px;
	}
	.more-link:focus-visible {
		outline: 3px solid var(--pub-on-stage);
		outline-offset: 2px;
	}
	@media (prefers-reduced-motion: reduce) {
		.poster img {
			animation: none;
		}
		.play,
		.pick::before {
			transition: none;
		}
		.poster:hover .play {
			transform: none;
		}
	}
</style>
