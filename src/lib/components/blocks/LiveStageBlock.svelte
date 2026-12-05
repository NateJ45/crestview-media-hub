<script lang="ts">
	// Watch: the live player while a service is on (or starts within 45 minutes), with a lit
	// "Live now" lamp; the rest of the week a clear off-air stage instead of the player's empty
	// "no live streams" box: when the next service is, the past services and a way to open the
	// player anyway. The clock is the church's (service-status.ts), so the words say "should be
	// on air": the page cannot see the stream itself. The player address is the Hub setting
	// `liveEmbedUrl`. After the catalogue's agenda countdown card. DESIGN.md "Recruiting blocks".
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import type { LiveStageBlock } from '#lib/blocks/types.js';
	import Icon from '#lib/components/Icon.svelte';
	import Button from '#lib/components/ui/Button.svelte';
	import StatusLamp from '#lib/components/ui/StatusLamp.svelte';
	import { liveEmbedUrl, thisSunday } from '#lib/content/hub.js';
	import { inWords, serviceMinutes, serviceStatus } from '#lib/service-status.js';
	import { withAmPm } from '#lib/team.js';

	let { block }: { block: LiveStageBlock } = $props();

	/** The player shows from this many minutes before a service. */
	const OPEN_BEFORE = 45;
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
	onMount(() => {
		now = new Date();
		const t = setInterval(() => (now = new Date()), 30_000);
		return () => clearInterval(t);
	});

	const status = $derived(serviceStatus(now, day));
	const on = $derived(
		status.state === 'live' || (status.state === 'next' && status.minutes <= OPEN_BEFORE)
	);
	const showPlayer = $derived(!!src && (on || forced));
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

<section class="stage-wrap" id={block.id} aria-label="Live stream" tabindex="-1" bind:this={wrap}>
	{#if showPlayer}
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
	{#if block.note}<p class="note">{block.note}</p>{/if}
</section>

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
</style>
