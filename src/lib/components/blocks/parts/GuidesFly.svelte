<script lang="ts">
	// Learn: the guides block's `fly` variant. A centred statement holds in the middle of the
	// screen, then blurs, fades and shrinks as the video cards fly in along curved 3D paths in a
	// set order (the centre top first, then its neighbours) and settle into a 3-column grid that
	// drifts up to show the last row. A tall track with a 100vh sticky stage; progress is
	// smoothed (blend = 1 - 0.82^dt). Only above 1000px with 6 or more cards; otherwise, under
	// reduced motion, or once keyboard focus enters the grid, a normal flowing grid. Maths:
	// src/lib/blocks/fly.ts. DESIGN.md "Public pages and blocks".
	import { onMount, tick } from 'svelte';
	import {
		canFly,
		cardFrame,
		driftAt,
		flyRanks,
		FLY,
		smoothTo,
		statementFrame,
		unitsAt
	} from '#lib/blocks/fly.js';
	import type { GuidesBlock } from '#lib/blocks/types.js';
	import Icon from '#lib/components/Icon.svelte';
	import { jobs } from '#lib/content/hub.js';
	import { page } from '$app/state';
	import { linksOf } from '#lib/training-links-page.js';
	import { guideLength, guideThumb } from '#lib/content/learn.js';

	let { block }: { block: GuidesBlock } = $props();
	const headId = $derived(`${block.id}-h`);
	const statement = $derived(
		block.statement?.trim() || 'Learn the jobs at home, at your own pace.'
	);

	// The free videos, the start-here ones first, then shortest first.
	const cards = linksOf(page.data)
		.guides.filter((g) => g.kind === 'Video' && guideThumb(g.href))
		.sort(
			(a, b) =>
				(a.level === 'start' ? 0 : 1) - (b.level === 'start' ? 0 : 1) ||
				(a.minutes ?? 999) - (b.minutes ?? 999)
		);
	const rank = flyRanks(cards.length);
	const rows = Math.ceil(cards.length / FLY.columns);
	const trackVh = 160 + rows * 55;

	const jobName = (k: string) =>
		k === 'general' ? 'Any job' : (jobs.find((j) => j.key === k)?.name ?? k);
	const primary = (g: (typeof cards)[number]) => g.jobs.find((j) => j !== 'general');

	let track = $state<HTMLElement>();
	let stage = $state<HTMLElement>();
	let gridEl = $state<HTMLElement>();
	let statementEl = $state<HTMLElement>();
	let flying = $state(false);
	let focused = $state(false);
	let reduced = false;
	let decideNow: (() => void) | undefined;

	function onFocusIn(e: FocusEvent) {
		if (!flying) return;
		focused = true;
		decideNow?.();
		const target = e.target as HTMLElement;
		tick().then(() => target.scrollIntoView({ block: 'center' }));
	}

	onMount(() => {
		if (!track || !stage || !gridEl || !statementEl) return;
		const mqCalm = matchMedia('(prefers-reduced-motion: reduce)');
		reduced = mqCalm.matches;
		let smooth = 0;
		let target = 0;
		let last = 0;
		let frame = 0;

		const items = () => [...(gridEl?.children ?? [])] as HTMLElement[];

		function clear() {
			for (const el of items()) {
				el.style.transform = '';
				el.style.filter = '';
				el.style.opacity = '';
				el.style.pointerEvents = '';
			}
			if (gridEl) gridEl.style.transform = '';
			if (statementEl) {
				statementEl.style.transform = '';
				statementEl.style.filter = '';
				statementEl.style.opacity = '';
			}
		}

		function render(p: number) {
			if (!stage || !gridEl || !statementEl) return;
			const w = stage.clientWidth;
			const h = stage.clientHeight;
			const u = unitsAt(p, cards.length);
			const s = statementFrame(u);
			statementEl.style.opacity = String(s.opacity);
			statementEl.style.filter = s.blur > 0.05 ? `blur(${s.blur.toFixed(2)}px)` : '';
			statementEl.style.transform = `scale(${s.scale.toFixed(4)})`;
			items().forEach((el, i) => {
				const f = cardFrame(u, i, rank, w, h);
				el.style.opacity = f.opacity.toFixed(3);
				el.style.pointerEvents = f.opacity < 0.5 ? 'none' : '';
				el.style.filter = f.blur > 0.05 ? `blur(${f.blur.toFixed(2)}px)` : '';
				el.style.transform =
					`translate3d(${f.x.toFixed(1)}px, ${f.y.toFixed(1)}px, ${f.z.toFixed(1)}px) ` +
					`rotateX(${f.rotateX.toFixed(2)}deg) rotateY(${f.rotateY.toFixed(2)}deg) ` +
					`rotateZ(${f.rotateZ.toFixed(2)}deg) scale(${f.scale.toFixed(4)})`;
			});
			// The whole grid drifts up to show the last row.
			const over = Math.max(0, gridEl.offsetHeight + gridEl.offsetTop - h);
			gridEl.style.transform = `translate3d(0, ${(-driftAt(u, cards.length) * over).toFixed(1)}px, 0)`;
		}

		function loop(now: number) {
			const dt = last ? Math.min((now - last) / 16.667, 6) : 1;
			last = now;
			smooth = smoothTo(smooth, target, dt);
			if (Math.abs(target - smooth) < 0.0004) smooth = target;
			render(smooth);
			if (smooth !== target) frame = requestAnimationFrame(loop);
			else {
				frame = 0;
				last = 0;
			}
		}
		function onScroll() {
			if (!flying || !track) return;
			const r = track.getBoundingClientRect();
			const range = r.height - innerHeight;
			target = range > 0 ? Math.min(1, Math.max(0, -r.top / range)) : 0;
			if (!frame) frame = requestAnimationFrame(loop);
		}

		// Decide between the flying version and the plain grid; redo on resize.
		let was = false;
		function decide() {
			const next = canFly(innerWidth, cards.length, reduced) && !focused;
			if (next === was) return;
			was = next;
			flying = next;
			cancelAnimationFrame(frame);
			frame = 0;
			last = 0;
			if (!next) clear();
			else
				tick().then(() => {
					smooth = target = 0;
					onScroll();
					smooth = target;
					render(smooth);
				});
		}
		const onResize = () => {
			decide();
			if (flying) onScroll();
		};
		const onCalm = () => {
			reduced = mqCalm.matches;
			decide();
		};
		decideNow = decide;
		decide();
		addEventListener('scroll', onScroll, { passive: true });
		addEventListener('resize', onResize);
		mqCalm.addEventListener('change', onCalm);
		return () => {
			cancelAnimationFrame(frame);
			removeEventListener('scroll', onScroll);
			removeEventListener('resize', onResize);
			mqCalm.removeEventListener('change', onCalm);
			decideNow = undefined;
			clear();
		};
	});
</script>

<section class="fly" data-flying={flying ? '' : undefined} aria-labelledby={headId}>
	<div class="track" bind:this={track} style:height={flying ? `${trackVh}vh` : undefined}>
		<div class="stage" bind:this={stage}>
			<div class="say" bind:this={statementEl}>
				{#if block.title}<p class="eyebrow">{block.title}</p>{/if}
				<h2 id={headId} class="statement">{statement}</h2>
			</div>
			<ul class="grid" bind:this={gridEl} onfocusin={onFocusIn}>
				{#each cards as g (g.href)}
					{@const thumb = guideThumb(g.href)}
					{@const job = primary(g)}
					<li class="cell">
						<a class="fcard" href={g.href} target="_blank" rel="noopener noreferrer">
							{#if thumb}
								<span class="thumb" aria-hidden="true">
									<img
										src={thumb}
										alt=""
										loading="eager"
										decoding="async"
										width="480"
										height="360"
									/>
								</span>
							{/if}
							<span class="job">
								{#if job}<span class="dot" style:background="var(--{job})" aria-hidden="true"
									></span>{/if}
								{job ? jobName(job) : 'Any job'}
							</span>
							<span class="ftitle">{g.title}</span>
							<span class="watch">
								<span>
									<span class="u">Watch</span>{#if g.minutes}, {guideLength(g.minutes)}{/if}
								</span>
								<Icon name="arrow-right" size={18} />
								<span class="visually-hidden"> (opens {g.source} in a new tab)</span>
							</span>
						</a>
					</li>
				{/each}
			</ul>
		</div>
	</div>
</section>

<style>
	.fly {
		display: block;
	}
	.stage {
		display: grid;
		gap: var(--s-6);
	}
	.say {
		text-align: center;
		padding-block: var(--s-4);
	}
	.eyebrow {
		margin: 0 0 var(--s-3);
		font-size: var(--t-sm);
		font-weight: var(--w-medium);
		color: var(--ink2);
	}
	.statement {
		margin: 0 auto;
		max-width: 14em;
		font-family: var(--sans);
		font-size: var(--pub-display-2);
		font-weight: var(--w-medium);
		letter-spacing: var(--track-tight);
		line-height: var(--lh-tight);
		color: var(--ink);
		text-wrap: balance;
	}
	.grid {
		display: grid;
		gap: var(--s-4);
		margin: 0;
		padding: 0;
		list-style: none;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 280px), 1fr));
	}
	@media (min-width: 1024px) {
		.grid {
			grid-template-columns: repeat(3, minmax(0, 1fr));
		}
	}
	.cell {
		display: block;
		min-width: 0;
	}
	.fcard {
		display: flex;
		flex-direction: column;
		gap: var(--s-2);
		height: 100%;
		padding: var(--s-3);
		border: 1px solid transparent;
		border-radius: var(--r-sm);
		color: var(--ink);
		text-decoration: none;
		transition: border-color var(--dur-2) var(--ease-out);
	}
	.thumb {
		display: block;
		aspect-ratio: 16 / 9;
		overflow: hidden;
		border-radius: var(--r-sm);
		background: var(--sf2);
	}
	.thumb img {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: cover;
	}
	.job {
		display: inline-flex;
		align-items: center;
		gap: var(--s-2);
		font-size: var(--t-sm);
		font-weight: var(--w-bold);
		color: var(--ink2);
	}
	.dot {
		width: 10px;
		height: 10px;
		border-radius: 50%;
	}
	.ftitle {
		font-family: var(--sans);
		font-size: var(--t-xl);
		font-weight: var(--w-medium);
		line-height: var(--lh-tight);
		letter-spacing: var(--track-tight);
		text-wrap: balance;
	}
	.watch {
		margin-top: auto;
		display: inline-flex;
		align-items: center;
		gap: var(--s-2);
		font-size: var(--t-sm);
		font-weight: var(--w-bold);
		color: var(--acc);
	}
	.u {
		text-underline-offset: 3px;
	}
	@media (hover: hover) {
		.fcard:hover {
			border-color: var(--ink3);
		}
		.fcard:hover .u {
			text-decoration: underline;
		}
	}
	.fcard:focus-visible {
		border-color: var(--ink3);
	}
	.fcard:focus-visible .u {
		text-decoration: underline;
	}

	/* The flying version: a tall track, a sticky stage, perspective. */
	[data-flying] .track {
		position: relative;
	}
	[data-flying] .stage {
		position: sticky;
		top: 0;
		display: block;
		height: 100vh;
		overflow: hidden;
		perspective: 1400px;
		perspective-origin: 50% 40%;
	}
	[data-flying] .say {
		position: absolute;
		inset: 0;
		display: grid;
		align-content: center;
		will-change: transform, filter, opacity;
		pointer-events: none;
	}
	[data-flying] .grid {
		position: relative;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		padding-block: 12vh 120px; /* raw-ok: offset or padding tied to this element's own geometry, no space step */
		transform-style: preserve-3d;
		will-change: transform;
	}
	[data-flying] .cell {
		will-change: transform, filter, opacity;
		backface-visibility: hidden;
	}
</style>
