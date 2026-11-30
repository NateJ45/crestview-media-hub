<script lang="ts">
	// "There is a path, and it is fun" (home, section 5.4): a dark band with a generic phone that
	// shows four drawn screens of the signed-in hub (a path, a lesson, badges, This Sunday) from
	// placeholder data. Previews are small presentational components, never the hub's own
	// components or data. Everything is readable from the server render: with no script, or
	// with reduced motion, the four screens are a row of small frames, each with its caption.
	// Enhanced, desktop (from 1024px): three columns; the frame is sticky in the centre while
	// the steps scroll past, and the screen cross-fades to the one whose marker is in view (an
	// IntersectionObserver, no pin, no snap). Enhanced, phone: one frame, labelled dots plus
	// Previous and Next, and a sideways swipe as an extra. The band bleeds from a pseudo-element
	// (as TryFormClosing does), so PageBlocks needs no change.
	import { onMount, tick } from 'svelte';
	import type { HubPreviewBlock, HubScreen } from '#lib/blocks/types.js';
	import DeviceFrame from '#lib/components/public/DeviceFrame.svelte';
	import PreviewBadges from '#lib/components/public/preview/PreviewBadges.svelte';
	import PreviewLesson from '#lib/components/public/preview/PreviewLesson.svelte';
	import PreviewPath from '#lib/components/public/preview/PreviewPath.svelte';
	import PreviewThisSunday from '#lib/components/public/preview/PreviewThisSunday.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import { previewFixture } from '#lib/content/preview-fixture.js';

	let { block }: { block: HubPreviewBlock } = $props();
	const headId = $derived(`${block.id}-h`);
	const screens = $derived(block.screens);
	const names = previewFixture.names;
	const describe = previewFixture.describe;

	let enhanced = $state(false);
	let wide = $state(false);
	let active = $state(0);
	let track = $state<HTMLElement>();
	let dots = $state<HTMLElement>();
	const cur = $derived(Math.max(0, Math.min(active, screens.length - 1)));
	const curKind = $derived<HubScreen>(screens[cur]?.screen ?? 'path');

	onMount(() => {
		const reduce = matchMedia('(prefers-reduced-motion: reduce)');
		const desk = matchMedia('(min-width: 1024px)');
		const sync = () => {
			enhanced = !reduce.matches;
			wide = desk.matches;
		};
		sync();
		reduce.addEventListener('change', sync);
		desk.addEventListener('change', sync);
		return () => {
			reduce.removeEventListener('change', sync);
			desk.removeEventListener('change', sync);
		};
	});

	// Desktop: the marker crossing the middle of the window decides the screen.
	$effect(() => {
		if (!enhanced || !wide || !track || typeof IntersectionObserver === 'undefined') return;
		const io = new IntersectionObserver(
			(entries) => {
				for (const e of entries) {
					if (e.isIntersecting) active = Number((e.target as HTMLElement).dataset.i ?? 0);
				}
			},
			{ rootMargin: '-50% 0px -50% 0px', threshold: 0 }
		);
		track.querySelectorAll('.seg').forEach((m) => io.observe(m));
		return () => io.disconnect();
	});

	function go(to: number) {
		const n = screens.length;
		if (n) active = ((to % n) + n) % n;
	}
	async function onDotKey(e: KeyboardEvent) {
		const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
		if (!d) return;
		e.preventDefault();
		go(cur + d);
		await tick();
		dots?.querySelectorAll<HTMLElement>('button')[cur]?.focus();
	}
	let startX = 0;
	function down(e: PointerEvent) {
		startX = e.clientX;
	}
	function up(e: PointerEvent) {
		const dx = e.clientX - startX;
		if (Math.abs(dx) > 48) go(cur + (dx < 0 ? 1 : -1));
	}
</script>

{#snippet screen(kind: HubScreen)}
	{#if kind === 'path'}<PreviewPath />
	{:else if kind === 'lesson'}<PreviewLesson />
	{:else if kind === 'badges'}<PreviewBadges />
	{:else}<PreviewThisSunday />{/if}
{/snippet}

{#snippet phone()}
	<div class="frame">
		<DeviceFrame label={describe[curKind]}>
			{#each screens as s, i (i)}
				<div class="layer" class:on={i === cur}>{@render screen(s.screen)}</div>
			{/each}
		</DeviceFrame>
	</div>
{/snippet}

{#snippet caps()}
	<div class="caps">
		{#each screens as s, i (i)}
			<div class="cap" class:on={i === cur} aria-hidden={i === cur ? undefined : 'true'}>
				<p class="eyebrow">{names[s.screen]}</p>
				<p class="ct">{s.caption}</p>
			</div>
		{/each}
	</div>
{/snippet}

<section class="band" id={block.id} aria-labelledby={headId}>
	<div class="in">
		<header class="words">
			<h2 id={headId} class="pub-display-2">{block.title}</h2>
			<p class="lede">{block.lede}</p>
		</header>

		<div class="stage" class:enh={enhanced} class:dsk={enhanced && wide}>
			<ol class="steps">
				{#each block.steps as step, i (i)}
					<li>
						<span class="num" aria-hidden="true">{i + 1}</span>
						<div>
							<h3>{step.title}</h3>
							<p>{step.text}</p>
						</div>
					</li>
				{/each}
			</ol>

			{#if !enhanced}
				<ul class="row">
					{#each screens as s, i (i)}
						<li>
							<div class="small">
								<DeviceFrame label={describe[s.screen]}>{@render screen(s.screen)}</DeviceFrame>
							</div>
							<p class="eyebrow">{names[s.screen]}</p>
							<p class="ct">{s.caption}</p>
						</li>
					{/each}
				</ul>
			{:else if wide}
				<div class="track" bind:this={track} style:--n={screens.length}>
					{#each screens as _, i (i)}
						<span class="seg" data-i={i} style:--i={i} aria-hidden="true"></span>
					{/each}
					<div class="pin">{@render phone()}</div>
				</div>
				<div class="capcol">
					<div class="capin">{@render caps()}</div>
				</div>
			{:else}
				<div class="mob">
					<!-- svelte-ignore a11y_no_static_element_interactions -->
					<div class="swipe" onpointerdown={down} onpointerup={up}>{@render phone()}</div>
					<div class="ctl">
						<button
							type="button"
							class="step"
							aria-label="Previous screen"
							onclick={() => go(cur - 1)}
						>
							<Icon name="arrow-left" size={20} />
						</button>
						<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
						<div
							class="dots"
							role="group"
							aria-label="Screens"
							bind:this={dots}
							onkeydown={onDotKey}
						>
							{#each screens as s, i (i)}
								<button
									type="button"
									class="dot"
									aria-label="Show screen {i + 1} of {screens.length}: {names[s.screen]}"
									aria-current={i === cur ? 'true' : undefined}
									onclick={() => go(i)}
								>
									<span></span>
								</button>
							{/each}
						</div>
						<button type="button" class="step" aria-label="Next screen" onclick={() => go(cur + 1)}>
							<Icon name="arrow-right" size={20} />
						</button>
					</div>
					{@render caps()}
				</div>
			{/if}
		</div>

		{#if block.note}<p class="note">{block.note}</p>{/if}
	</div>
</section>

<style>
	.band {
		position: relative;
		isolation: isolate;
		padding-block: var(--pub-section);
		scroll-margin-top: var(--sticky-top);
		color: var(--pub-on-stage);
	}
	.band::before {
		content: '';
		position: absolute;
		z-index: -1;
		inset: 0 calc(50% - 50vw);
		background: var(--pub-stage);
	}
	.in {
		display: grid;
		gap: var(--s-8);
		width: 100%;
		min-width: 0;
	}
	.words {
		display: grid;
		gap: var(--s-4);
		min-width: 0;
	}
	h2 {
		color: var(--pub-on-stage);
		overflow-wrap: break-word;
	}
	.lede {
		max-width: 34em;
		margin: 0;
		font-size: var(--pub-lede);
		line-height: 1.4;
		color: var(--pub-quiet-on-stage);
	}
	.stage {
		display: grid;
		gap: var(--s-8);
		min-width: 0;
	}

	/* The three steps. */
	.steps {
		display: grid;
		gap: var(--s-5);
		margin: 0;
		padding: 0;
		list-style: none;
		align-content: start;
	}
	.steps li {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		gap: var(--s-4);
		align-items: start;
	}
	.num {
		min-width: 1.1em;
		font-size: var(--pub-statement);
		font-weight: 800;
		line-height: 1;
		letter-spacing: -0.03em;
		color: var(--pub-quiet-on-stage);
	}
	.steps h3 {
		margin: 0;
		font-size: var(--pub-lede);
		font-weight: 800;
		line-height: 1.2;
		color: var(--pub-on-stage);
	}
	.steps p {
		margin: var(--s-1) 0 0;
		color: var(--pub-quiet-on-stage);
		line-height: 1.45;
	}

	/* Captions. */
	.eyebrow {
		margin: 0;
		font-size: var(--t-sm);
		font-weight: 700;
		/* The sky on navy is for marks; as words it takes the lighter on-navy blue. */
		color: var(--n-blue);
	}
	.ct {
		margin: var(--s-1) 0 0;
		font-size: var(--pub-lede);
		line-height: 1.35;
		color: var(--pub-on-stage);
	}
	.note {
		max-width: 40em;
		margin: 0;
		font-size: var(--t-sm);
		line-height: 1.45;
		color: var(--pub-quiet-on-stage);
	}

	/* No script, or reduced motion: four small frames in a row, each with its caption. */
	.row {
		display: flex;
		gap: var(--s-5);
		margin: 0;
		padding: 0 0 var(--s-2);
		list-style: none;
		overflow-x: auto;
		scroll-snap-type: x proximity;
	}
	.row li {
		flex: none;
		display: grid;
		align-content: start;
		gap: var(--s-2);
		width: min(70vw, 240px);
		scroll-snap-align: start;
	}
	.small {
		--frame-w: 100%;
		margin-bottom: var(--s-2);
	}

	/* Enhanced, phone. */
	.mob {
		display: grid;
		justify-items: center;
		gap: var(--s-4);
		min-width: 0;
	}
	.mob .swipe {
		touch-action: pan-y;
		width: 100%;
	}
	.mob .frame {
		--frame-w: min(78vw, 320px);
	}
	.frame {
		display: flex;
		justify-content: center;
	}
	.layer {
		position: absolute;
		inset: 0;
		opacity: 0;
		visibility: hidden;
		transition:
			opacity 300ms ease,
			visibility 0s linear 300ms;
	}
	.layer.on {
		opacity: 1;
		visibility: visible;
		transition-delay: 0s;
	}
	.ctl {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: var(--s-1);
	}
	.dots {
		display: flex;
	}
	.step,
	.dot {
		display: grid;
		place-items: center;
		width: 44px;
		height: 44px;
		padding: 0;
		border: 0;
		border-radius: 50%;
		background: transparent;
		color: var(--pub-on-stage);
		cursor: pointer;
	}
	.step {
		border: 1px solid color-mix(in srgb, var(--pub-on-stage) 40%, transparent);
	}
	.dot span {
		width: 10px;
		height: 10px;
		border-radius: 50%;
		border: 2px solid var(--pub-quiet-on-stage);
		transition:
			background-color 200ms ease,
			transform 200ms ease;
	}
	.dot[aria-current='true'] span {
		background: var(--pub-on-stage);
		border-color: var(--pub-on-stage);
		transform: scale(1.25);
	}
	.step:focus-visible,
	.dot:focus-visible {
		outline: 3px solid var(--pub-on-stage);
		outline-offset: 2px;
	}
	.caps {
		display: grid;
		width: 100%;
		min-width: 0;
	}
	.cap {
		grid-area: 1 / 1;
		opacity: 0;
		visibility: hidden;
		transition:
			opacity 300ms ease,
			visibility 0s linear 300ms;
	}
	.cap.on {
		opacity: 1;
		visibility: visible;
		transition-delay: 0s;
	}
	.mob .caps {
		max-width: 26rem;
		text-align: center;
	}

	@media (min-width: 640px) {
		.stage:not(.enh) .steps {
			grid-template-columns: repeat(3, minmax(0, 1fr));
			gap: var(--s-8);
		}
	}
	@media (min-width: 1024px) {
		.row {
			display: grid;
			grid-template-columns: repeat(4, minmax(0, 1fr));
			margin: 0;
			padding: 0;
			overflow: visible;
			gap: var(--s-6);
		}
		.row li {
			width: auto;
			max-width: 240px;
		}
		.stage.dsk {
			grid-template-columns: minmax(0, 3fr) 360px minmax(0, 3fr);
			gap: var(--s-8);
			align-items: start;
		}
		.stage.dsk .steps {
			gap: var(--s-8);
			padding-top: 2vh;
		}
		.track {
			position: relative;
			height: calc(70vh * var(--n, 4));
		}
		.seg {
			position: absolute;
			left: 0;
			right: 0;
			top: calc(var(--i) * (100% / var(--n)));
			height: calc(100% / var(--n));
			pointer-events: none;
		}
		.pin {
			position: sticky;
			top: calc(var(--sticky-top) + 2vh);
		}
		.pin .frame {
			--frame-w: min(300px, calc((100svh - var(--sticky-top) - 6vh) * 9 / 19.5));
		}
		.capcol {
			align-self: stretch;
		}
		.capin {
			position: sticky;
			top: calc(var(--sticky-top) + 2vh);
			padding-top: 12vh;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.layer,
		.cap,
		.dot span {
			transition: none;
		}
	}
</style>
