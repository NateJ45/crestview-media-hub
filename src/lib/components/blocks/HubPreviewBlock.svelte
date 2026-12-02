<script lang="ts">
	// "There is a path, and it is fun" (home, section 5.4): a dark band with a generic phone that
	// shows four drawn screens of the signed-in hub (a path, a lesson, badges, This Sunday) from
	// placeholder data. Previews are small presentational components, never the hub's own
	// components or data. Everything is readable from the server render: with no script, or
	// with reduced motion, the four screens are a row of small frames, each with its caption.
	// Enhanced, desktop (from 1024px): ONE sticky stage in a track of about 4 x 55vh. Left: the
	// heading, the three steps as a row of small chips (context), then the driver, a numbered
	// list of the four screens; right: the phone. How far the track has scrolled picks the
	// active item, whose progress line fills; the items are buttons that scroll the track to
	// them. No pin, no snap: the page scroll stays the browser's own. Enhanced, phone: heading,
	// lede, the steps as a list, one frame, a segmented control of the four screen names with
	// Previous and Next, then the caption (a sideways swipe is an extra). The band bleeds from a
	// pseudo-element (as TryFormClosing does), so PageBlocks needs no change.
	import { onMount, tick } from 'svelte';
	import '../public/round-edge.css';
	import {
		screenAt,
		screenProgress,
		scrollTargetFor,
		trackProgress
	} from '#lib/blocks/hub-preview.js';
	import type { HubPreviewBlock, HubScreen } from '#lib/blocks/types.js';
	import DeviceFrame from '#lib/components/public/DeviceFrame.svelte';
	import PreviewBadges from '#lib/components/public/preview/PreviewBadges.svelte';
	import PreviewLesson from '#lib/components/public/preview/PreviewLesson.svelte';
	import PreviewPath from '#lib/components/public/preview/PreviewPath.svelte';
	import PreviewThisSunday from '#lib/components/public/preview/PreviewThisSunday.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import HubPreviewCards from './parts/HubPreviewCards.svelte';
	import { previewFixture } from '#lib/content/preview-fixture.js';

	let { block }: { block: HubPreviewBlock } = $props();
	const headId = $derived(`${block.id}-h`);
	const screens = $derived(block.screens);
	const names = previewFixture.names;
	const describe = previewFixture.describe;

	let enhanced = $state(false);
	let wide = $state(false);
	let active = $state(0);
	let prog = $state(0);
	let track = $state<HTMLElement>();
	let pin = $state<HTMLElement>();
	let drive = $state<HTMLElement>();
	let segs = $state<HTMLElement>();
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

	// Desktop: the track's scroll position decides the screen and fills its line.
	$effect(() => {
		if (!enhanced || !wide || !track || !pin) return;
		const t = track;
		const p = pin;
		let raf = 0;
		const read = () => {
			raf = 0;
			const stick = parseFloat(getComputedStyle(p).top) || 0;
			const r = t.getBoundingClientRect();
			const v = trackProgress(r.top, stick, r.height, p.offsetHeight);
			active = screenAt(v, screens.length);
			prog = screenProgress(v, screens.length);
		};
		const queue = () => {
			if (!raf) raf = requestAnimationFrame(read);
		};
		read();
		addEventListener('scroll', queue, { passive: true });
		addEventListener('resize', queue);
		return () => {
			removeEventListener('scroll', queue);
			removeEventListener('resize', queue);
			if (raf) cancelAnimationFrame(raf);
		};
	});

	function go(to: number) {
		const n = screens.length;
		if (n) active = ((to % n) + n) % n;
	}
	// Desktop: scroll the track so screen i is the active one.
	function jump(i: number) {
		const n = screens.length;
		if (!track || !pin || !n) return;
		const stick = parseFloat(getComputedStyle(pin).top) || 0;
		const r = track.getBoundingClientRect();
		const y = scrollTargetFor(i, n, r.top + scrollY, stick, r.height - pin.offsetHeight);
		active = i;
		scrollTo({ top: y, behavior: 'smooth' });
	}
	async function onDriveKey(e: KeyboardEvent) {
		const n = screens.length;
		const to =
			e.key === 'ArrowDown' || e.key === 'ArrowRight'
				? cur + 1
				: e.key === 'ArrowUp' || e.key === 'ArrowLeft'
					? cur - 1
					: e.key === 'Home'
						? 0
						: e.key === 'End'
							? n - 1
							: -1;
		if (to < 0 && e.key !== 'ArrowUp' && e.key !== 'ArrowLeft') return;
		e.preventDefault();
		const next = Math.max(0, Math.min(n - 1, to));
		jump(next);
		await tick();
		drive?.querySelectorAll<HTMLElement>('button')[next]?.focus();
	}
	async function onSegKey(e: KeyboardEvent) {
		const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
		if (!d) return;
		e.preventDefault();
		go(cur + d);
		await tick();
		segs?.querySelectorAll<HTMLElement>('button')[cur]?.focus();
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

{#snippet words(id: string | undefined)}
	<header class="words">
		<h2 {id} class="pub-display-2">{block.title}</h2>
		<p class="lede">{block.lede}</p>
	</header>
{/snippet}

{#if block.variant === 'cards'}
	<HubPreviewCards {block} />
{:else}
	<section class="band edge-both-before" id={block.id} aria-labelledby={headId}>
		<div class="in">
			<!-- Both layouts are in the server render and CSS picks one from first paint (html.js and
		     .calm come from app.html): .desk (script on, motion allowed, from 1024px) or .flat (the
		     rest: four small frames, or on phones one frame with its controls). -->
			<div class="track desk" bind:this={track} style:--n={screens.length}>
				<div class="pin" bind:this={pin}>
					<div class="left">
						{@render words(headId)}
						<ol class="chips">
							{#each block.steps as step, i (i)}
								<li>
									<span class="cn" aria-hidden="true">{i + 1}</span>
									<span class="ctext"><strong>{step.title}</strong> {step.text}</span>
								</li>
							{/each}
						</ol>
						<ol
							class="drive"
							bind:this={drive}
							style:--p={prog}
							aria-label="The hub, screen by screen"
						>
							{#each screens as s, i (i)}
								<li class:on={i === cur}>
									<button
										type="button"
										aria-current={i === cur ? 'true' : undefined}
										onclick={() => jump(i)}
										onkeydown={onDriveKey}
									>
										<span class="ind" aria-hidden="true">{i + 1}</span>
										<span class="tx">
											<span class="nm">{names[s.screen]}</span>
											<span class="cp">{s.caption}</span>
										</span>
										<span class="bar" aria-hidden="true"><i></i></span>
									</button>
								</li>
							{/each}
						</ol>
					</div>
					<div class="right">{@render phone()}</div>
				</div>
			</div>

			<div class="flat">
				{@render words(undefined)}

				<div class="stage plain">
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
				</div>

				<div class="stage enh">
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
					<div class="mob">
						<!-- svelte-ignore a11y_no_static_element_interactions -->
						<div class="swipe" onpointerdown={down} onpointerup={up}>{@render phone()}</div>
						<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
						<div
							class="segs"
							role="group"
							aria-label="Screens"
							bind:this={segs}
							onkeydown={onSegKey}
						>
							{#each screens as s, i (i)}
								<button
									type="button"
									class="seg"
									aria-current={i === cur ? 'true' : undefined}
									onclick={() => go(i)}
								>
									{names[s.screen]}
								</button>
							{/each}
						</div>
						<div class="ctl">
							<button
								type="button"
								class="step"
								aria-label="Previous screen"
								onclick={() => go(cur - 1)}
							>
								<Icon name="arrow-left" size={20} />
							</button>
							<span class="count" aria-hidden="true">{cur + 1} / {screens.length}</span>
							<button
								type="button"
								class="step"
								aria-label="Next screen"
								onclick={() => go(cur + 1)}
							>
								<Icon name="arrow-right" size={20} />
							</button>
						</div>
						{@render caps()}
					</div>
				</div>
			</div>

			{#if block.note}<p class="note">{block.note}</p>{/if}
		</div>
	</section>
{/if}

<style>
	.band {
		position: relative;
		isolation: isolate;
		padding-block: var(--pub-section);
		scroll-margin-top: var(--pub-anchor);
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
		gap: var(--pub-stack-2);
		width: 100%;
		min-width: 0;
	}
	.words {
		display: grid;
		gap: var(--pub-stack-1);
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
	.flat {
		display: grid;
		gap: var(--s-8);
		min-width: 0;
	}
	.stage {
		display: grid;
		gap: var(--s-8);
		min-width: 0;
	}
	/* Which layout: decided in CSS from first paint (html.js and html.calm are set in app.html). */
	.desk,
	.stage.enh {
		display: none;
	}
	:global(html.js:not(.calm)) .stage.plain {
		display: none;
	}
	:global(html.js:not(.calm)) .stage.enh {
		display: grid;
	}

	/* The three steps (phone and no-script). */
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
		font-weight: 600;
		line-height: 1;
		letter-spacing: -0.03em;
		color: var(--pub-quiet-on-stage);
	}
	.steps h3 {
		margin: 0;
		font-size: var(--pub-lede);
		font-weight: 600;
		line-height: 1.2;
		color: var(--pub-on-stage);
	}
	.steps p {
		margin: var(--s-1) 0 0;
		color: var(--pub-quiet-on-stage);
		line-height: 1.45;
	}
	.stage.enh .steps {
		gap: var(--s-4);
	}
	.stage.enh .num {
		font-size: var(--pub-lede);
	}

	/* Captions. */
	.eyebrow {
		margin: 0;
		font-size: var(--t-sm);
		font-weight: 600;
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

	/* The phone frame and its screens (all enhanced layouts). */
	.frame {
		display: flex;
		justify-content: center;
	}
	.layer {
		position: absolute;
		inset: 0;
		opacity: 0;
		visibility: hidden;
		transform: translateY(8px);
		transition:
			opacity 300ms ease,
			transform 300ms ease,
			visibility 0s linear 300ms;
	}
	.layer.on {
		opacity: 1;
		visibility: visible;
		transform: none;
		transition-delay: 0s;
	}

	/* Enhanced, phone. */
	.mob {
		padding-bottom: var(--dock-clear);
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
		--frame-w: min(78vw, 320px, calc(min(62svh, 520px) * 9 / 19.5));
	}
	.segs {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: var(--s-2);
		width: 100%;
		max-width: 26rem;
	}
	.seg {
		min-height: 44px;
		padding: 0 var(--s-3);
		border: 1px solid color-mix(in srgb, var(--pub-on-stage) 28%, transparent);
		border-radius: 999px;
		background: transparent;
		font: inherit;
		font-size: var(--t-sm);
		font-weight: 600;
		white-space: nowrap;
		color: var(--pub-quiet-on-stage);
		cursor: pointer;
		transition:
			background-color 200ms ease,
			color 200ms ease;
	}
	.seg[aria-current='true'] {
		background: var(--pub-on-stage);
		color: var(--pub-stage);
	}
	.ctl {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: var(--s-4);
	}
	.count {
		min-width: 4ch;
		text-align: center;
		font-size: var(--t-sm);
		font-variant-numeric: tabular-nums;
		color: var(--pub-quiet-on-stage);
	}
	.step {
		display: grid;
		place-items: center;
		width: 44px;
		height: 44px;
		padding: 0;
		border: 1px solid color-mix(in srgb, var(--pub-on-stage) 40%, transparent);
		border-radius: 50%;
		background: transparent;
		color: var(--pub-on-stage);
		cursor: pointer;
	}
	.step:focus-visible,
	.seg:focus-visible,
	.drive button:focus-visible {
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
		.stage.plain .steps {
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

		/* Enhanced, desktop: one sticky stage in a tall track. */
		:global(html.js:not(.calm)) .flat {
			display: none;
		}
		:global(html.js:not(.calm)) .desk {
			display: block;
		}
		.track {
			position: relative;
			height: calc(55vh * var(--n, 4));
		}
		.pin {
			position: sticky;
			top: var(--sticky-top);
			height: calc(100svh - var(--sticky-top));
			min-height: 30rem;
			display: grid;
			grid-template-columns: minmax(0, 1fr) clamp(280px, 30vw, 400px);
			gap: var(--s-10, 4rem);
			align-items: center;
		}
		.left {
			display: grid;
			gap: var(--s-6);
			align-content: center;
			min-width: 0;
		}
		.right {
			display: grid;
			place-items: center;
			min-width: 0;
			width: 100%;
		}
		.right .frame {
			width: 100%;
			/* a definite width: the height cap (stage minus 6rem) times the aspect ratio */
			--frame-w: min(42vh, 400px, calc((100svh - var(--sticky-top) - 6rem) * 9 / 19.5));
		}

		/* The three steps: context, a compact row. */
		.chips {
			display: grid;
			grid-template-columns: repeat(3, minmax(0, 1fr));
			gap: var(--s-4);
			margin: 0;
			padding: 0;
			list-style: none;
		}
		.chips li {
			display: grid;
			grid-template-columns: auto minmax(0, 1fr);
			gap: var(--s-2);
			align-items: start;
		}
		.cn {
			display: grid;
			place-items: center;
			width: 22px;
			height: 22px;
			border-radius: 50%;
			border: 1px solid color-mix(in srgb, var(--pub-on-stage) 40%, transparent);
			font-size: var(--t-xs);
			line-height: 1;
			color: var(--pub-on-stage);
		}
		.ctext {
			font-size: var(--t-sm);
			line-height: 1.4;
			color: var(--pub-quiet-on-stage);
		}
		.ctext strong {
			display: block;
			font-weight: 600;
			color: var(--pub-on-stage);
		}

		/* The driver: a numbered list of the four screens. */
		.drive {
			margin: 0;
			padding: 0;
			list-style: none;
			border-bottom: 1px solid color-mix(in srgb, var(--pub-on-stage) 18%, transparent);
		}
		.drive li {
			border-top: 1px dotted color-mix(in srgb, var(--pub-on-stage) 30%, transparent);
		}
		.drive button {
			position: relative;
			display: grid;
			grid-template-columns: auto minmax(0, 1fr);
			gap: var(--s-4);
			align-items: start;
			width: 100%;
			padding: var(--s-3) 0;
			border: 0;
			background: transparent;
			font: inherit;
			text-align: left;
			color: var(--pub-quiet-on-stage);
			cursor: pointer;
		}
		.ind {
			display: grid;
			place-items: center;
			width: 28px;
			height: 28px;
			border-radius: 50%;
			border: 1.5px solid currentColor;
			font-size: var(--t-sm);
			font-weight: 600;
			line-height: 1;
			transition:
				background-color 200ms ease,
				color 200ms ease;
		}
		.tx {
			display: grid;
			gap: 2px;
			min-width: 0;
		}
		.nm {
			font-size: var(--pub-lede);
			font-weight: 600;
			line-height: 1.25;
			letter-spacing: -0.01em;
		}
		.cp {
			font-size: var(--t-sm);
			line-height: 1.4;
		}
		.drive li.on button {
			color: var(--pub-on-stage);
		}
		.drive li.on .ind {
			background: var(--pub-on-stage);
			border-color: var(--pub-on-stage);
			color: var(--pub-stage);
		}
		.drive button:hover:not([aria-current='true']) {
			color: color-mix(in srgb, var(--pub-on-stage) 80%, var(--pub-quiet-on-stage));
		}
		/* A slim line that fills while its item is the active one. */
		.bar {
			position: absolute;
			inset: auto 0 0 0;
			height: 2px;
			background: color-mix(in srgb, var(--pub-on-stage) 14%, transparent);
			opacity: 0;
		}
		.bar i {
			display: block;
			height: 100%;
			background: var(--pub-on-stage);
			transform: scaleX(0);
			transform-origin: left;
		}
		.drive li.on .bar {
			opacity: 1;
		}
		.drive li.on .bar i {
			transform: scaleX(var(--p, 0));
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.layer,
		.cap,
		.seg,
		.ind {
			transition: none;
		}
		.layer {
			transform: none;
		}
	}
</style>
