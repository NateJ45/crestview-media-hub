<script lang="ts">
	// The moments showcase (home). A dark full-screen stage: photos arrive in five staggered
	// columns, alternate columns sliding in from above and below, then the centre tile grows
	// until it fills the screen as the first featured moment; after that you step through the
	// featured moments (arrows, thumbnails, Previous and Next). From 768px up. Phones get a
	// strip of portrait tiles that snap-scroll. GSAP only through loadMotion(), in onMount, and
	// reverted on destroy. Reduced motion: the finished featured state at once, no auto-advance,
	// videos on their poster. Only public-ready items draw (resolveMoments); fewer than 5 are
	// topped up with the approved photos. DESIGN.md "Public pages and blocks".
	import { onMount, tick } from 'svelte';
	import { fade } from 'svelte/transition';
	import { cubicInOut } from 'svelte/easing';
	import { page } from '$app/state';
	import {
		ARRIVE_EASE,
		arrangeTiles,
		columnDirection,
		counterOf,
		fallbackMoments,
		featuredCount,
		planMoments,
		resolveMoments,
		rowsFor,
		stepIndex
	} from '#lib/blocks/moments.js';
	import type { MomentsBlock } from '#lib/blocks/types.js';
	import Icon from '#lib/components/Icon.svelte';
	import { loadMotion } from '#lib/components/public/gsap.js';
	import { photos } from '#lib/content/photos.js';

	let { block }: { block: MomentsBlock } = $props();
	const headId = $derived(`${block.id}-h`);

	const plan = $derived(
		planMoments(
			resolveMoments(block.items, page.data.libraryPhotos, page.data.libraryVideos),
			fallbackMoments(Object.values(photos))
		)
	);
	const all = $derived(plan.moments);
	const feat = $derived(
		plan.mode === 'stage' ? all.slice(0, featuredCount(block.featured, all.length)) : []
	);
	const tiles = $derived(plan.mode === 'stage' ? arrangeTiles(all.length) : null);
	const ROWS = rowsFor();

	let root = $state<HTMLElement>();
	let stage = $state<HTMLElement>();
	let rail = $state<HTMLElement>();

	let active = $state(0);
	let dir = $state<1 | -1>(1);
	let phoneIndex = $state(0);
	let paused = $state(false);
	let interacted = $state(false);
	let inView = $state(false);
	let desktop = $state(true);
	let reduced = $state(false);
	let mounted = $state(false);
	/** final: the featured view; pre and arriving: the grid is on screen. */
	let phase = $state<'final' | 'pre' | 'arriving'>('final');
	let armed = $state(false);

	const current = $derived(feat[active] ?? feat[0]);
	const count = $derived(counterOf(active, feat.length));
	const phoneCount = $derived(counterOf(phoneIndex, all.length));
	const auto = $derived(
		plan.mode === 'stage' &&
			desktop &&
			phase === 'final' &&
			inView &&
			!paused &&
			!interacted &&
			feat.length > 1
	);

	function step(by: 1 | -1, user: boolean) {
		if (!feat.length) return;
		dir = by;
		active = stepIndex(active, by, feat.length);
		if (user) interacted = true;
	}
	function pick(i: number) {
		if (i === active) return;
		dir = i > active ? 1 : -1;
		active = i;
		interacted = true;
	}
	function toggle() {
		if (paused) {
			paused = false;
			interacted = false;
		} else paused = true;
	}

	function railGo(i: number) {
		if (!rail) return;
		const n = Math.max(0, Math.min(all.length - 1, i));
		const tile = rail.children[n] as HTMLElement | undefined;
		if (!tile) return;
		rail.scrollTo({
			left: tile.offsetLeft - (rail.clientWidth - tile.clientWidth) / 2,
			behavior: reduced ? 'auto' : 'smooth'
		});
		phoneIndex = n;
	}
	let railFrame = 0;
	function onRailScroll() {
		cancelAnimationFrame(railFrame);
		railFrame = requestAnimationFrame(() => {
			if (!rail) return;
			const mid = rail.scrollLeft + rail.clientWidth / 2;
			let best = 0;
			let dist = Infinity;
			for (let i = 0; i < rail.children.length; i++) {
				const c = rail.children[i] as HTMLElement;
				const d = Math.abs(c.offsetLeft + c.clientWidth / 2 - mid);
				if (d < dist) {
					dist = d;
					best = i;
				}
			}
			phoneIndex = best;
		});
	}

	function onKey(e: KeyboardEvent) {
		if (plan.mode !== 'stage' || e.altKey || e.ctrlKey || e.metaKey) return;
		const by = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
		if (!by) return;
		e.preventDefault();
		if (desktop) step(by, true);
		else railGo(phoneIndex + by);
	}

	/** The clip-path wipe of a featured moment arriving: from the bottom going on, from the top going back. */
	function wipe(_node: Element, o: { dir: 1 | -1 }) {
		return {
			duration: reduced ? 0 : 700,
			easing: cubicInOut,
			css: (t: number) =>
				o.dir > 0
					? `clip-path: inset(${(1 - t) * 100}% 0 0 0)`
					: `clip-path: inset(0 0 ${(1 - t) * 100}% 0)`
		};
	}

	// Videos play only in the featured layer, only while not paused.
	$effect(() => {
		const run = mounted && !paused && !reduced;
		void active;
		void phase;
		if (!root) return;
		tick().then(() => {
			root?.querySelectorAll<HTMLVideoElement>('.feat video').forEach((v) => {
				if (run && phase === 'final') v.play().catch(() => {});
				else v.pause();
			});
		});
	});

	// Auto-advance: only while in view, not paused and untouched.
	$effect(() => {
		if (!auto) return;
		const id = setInterval(() => step(1, false), 6000);
		return () => clearInterval(id);
	});

	onMount(() => {
		if (!root) return;
		let gone = false;
		let played = false;
		let triggered = false;
		let ctx: { revert: () => void } | undefined;
		let tl: { play: () => unknown } | undefined;
		let resizeTimer: ReturnType<typeof setTimeout> | undefined;
		let lastWidth = root.clientWidth;

		const mqDesk = matchMedia('(min-width: 768px)');
		const mqCalm = matchMedia('(prefers-reduced-motion: reduce)');
		desktop = mqDesk.matches;
		reduced = mqCalm.matches;
		paused = reduced;
		mounted = true;

		function settle() {
			ctx?.revert();
			ctx = undefined;
			tl = undefined;
			phase = 'final';
		}

		async function build() {
			if (gone || played || !stage || plan.mode !== 'stage') return;
			ctx?.revert();
			armed = true;
			phase = 'pre';
			await tick();
			const { gsap } = await loadMotion();
			if (gone || played || !stage) return;
			const rect = stage.getBoundingClientRect();
			const W = rect.width;
			const H = rect.height;
			stage.style.setProperty('--ar', String(H / W));
			const q = gsap.utils.selector(stage);
			const cols = q('.col') as HTMLElement[];
			const centre = q('.tile[data-centre]')[0] as HTMLElement | undefined;
			if (!centre || !cols.length) return settle();
			const tr = centre.getBoundingClientRect();
			const scale = W / tr.width;
			const dx = rect.left + W / 2 - (tr.left + tr.width / 2);
			const dy = rect.top + H / 2 - (tr.top + tr.height / 2);
			const colH = cols[0].getBoundingClientRect().height;
			const img = centre.querySelector('img');

			ctx = gsap.context(() => {
				const t = gsap.timeline({
					paused: true,
					onComplete: () => {
						played = true;
						settle();
					}
				});
				if (img) gsap.set(img, { scale: 1.04 });
				// Five columns, alternately from above and below, 3.2s in all.
				t.fromTo(
					cols,
					{ y: (i: number) => columnDirection(i) * (H + colH) },
					{ y: 0, duration: 2.6, ease: ARRIVE_EASE, stagger: 0.15 },
					0
				);
				// The centre tile grows to fill the screen (FLIP: it is already in its final cell).
				t.to(centre, { x: dx, y: dy, scale, duration: 2, ease: 'expo.inOut' }, 1.2);
				// Then the words, marks, thumbnails and counter.
				const ui = q('.ui-in');
				t.from(q('.cap-in'), { yPercent: 115, duration: 0.9, ease: 'power3.out' }, 2.9);
				t.fromTo(
					q('.mark path'),
					{ strokeDashoffset: 1 },
					{ strokeDashoffset: 0, duration: 0.8, ease: 'power2.out' },
					3.0
				);
				t.from(
					q('.thumb'),
					{ yPercent: 130, opacity: 0, duration: 0.7, stagger: 0.05, ease: 'power3.out' },
					3.0
				);
				t.from(
					q('.roll'),
					{ yPercent: 110, duration: 0.7, stagger: 0.08, ease: 'power3.out' },
					3.1
				);
				t.from(ui, { opacity: 0, duration: 0.5 }, 3.2);
				tl = t;
			}, stage);
			if (triggered) go();
		}

		function go() {
			if (!tl || played) return;
			phase = 'arriving';
			tl.play();
		}

		// 40% in view: play the arrival once. Any amount in view counts for auto-advance.
		const io = new IntersectionObserver(
			(entries) => {
				for (const e of entries) {
					inView = e.isIntersecting && e.intersectionRatio >= 0.1;
					if (e.intersectionRatio >= 0.4 && !triggered) {
						triggered = true;
						go();
					}
				}
			},
			{ threshold: [0, 0.1, 0.4] }
		);
		io.observe(root);

		if (plan.mode === 'stage' && desktop && !reduced) build().catch(() => settle());

		function onResize() {
			if (!root || root.clientWidth === lastWidth) return;
			lastWidth = root.clientWidth;
			clearTimeout(resizeTimer);
			resizeTimer = setTimeout(() => {
				if (played || phase === 'arriving') return;
				if (mqDesk.matches && !mqCalm.matches) build().catch(() => settle());
				else settle();
			}, 200);
		}
		const onDesk = () => {
			desktop = mqDesk.matches;
			if (!desktop && !played) settle();
		};
		const onCalm = () => {
			reduced = mqCalm.matches;
			if (reduced) {
				paused = true;
				if (!played) settle();
			}
		};
		window.addEventListener('resize', onResize);
		mqDesk.addEventListener('change', onDesk);
		mqCalm.addEventListener('change', onCalm);

		return () => {
			gone = true;
			io.disconnect();
			clearTimeout(resizeTimer);
			cancelAnimationFrame(railFrame);
			window.removeEventListener('resize', onResize);
			mqDesk.removeEventListener('change', onDesk);
			mqCalm.removeEventListener('change', onCalm);
			ctx?.revert();
		};
	});

	const label = (m: { caption: string }, i: number) => m.caption || `Moment ${i + 1}`;
</script>

{#snippet bar(n: number, total: number)}
	<span class="count" role="img" aria-label="Moment {n} of {total}">
		<span class="roll" style:width="{String(total).length}ch" aria-hidden="true">
			<span class="digits" style:transform="translateY(calc(-1em * {n - 1}))">
				{#each { length: total } as _, k (k)}<span>{k + 1}</span>{/each}
			</span>
		</span>
		<span class="bar-line" aria-hidden="true"></span>
		<span class="total" aria-hidden="true">{total}</span>
	</span>
{/snippet}

{#if plan.mode === 'stage' && tiles && current}
	<!-- Arrow keys step through the moments while focus is anywhere inside the block. -->
	<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
	<section
		class="mo"
		data-phase={phase}
		aria-labelledby={headId}
		bind:this={root}
		onkeydown={onKey}
	>
		<h2 class="eyebrow" id={headId}>{block.title}</h2>

		<div class="stage" bind:this={stage} style:--rows={ROWS}>
			{#if armed}
				<div class="grid" aria-hidden="true" style:--mid={tiles.centre.row}>
					{#each tiles.grid as col, c (c)}
						<div class="col" class:mid={c === tiles.centre.col} data-odd={c % 2}>
							{#each col as idx, r (r)}
								{@const m = all[idx]}
								<div
									class="tile"
									data-centre={c === tiles.centre.col && r === tiles.centre.row ? '' : undefined}
								>
									{#if m.still}
										<img
											src={m.still.src}
											srcset={m.still.srcset}
											sizes={c === tiles.centre.col && r === tiles.centre.row ? '100vw' : '20vw'}
											alt=""
											loading="eager"
											decoding="async"
											style:object-position={m.still.position}
										/>
									{/if}
								</div>
							{/each}
						</div>
					{/each}
				</div>
			{/if}

			<div class="feat">
				{#each [active] as a (a)}
					{@const m = feat[a]}
					<div class="layer" in:wipe={{ dir }} out:fade={{ duration: reduced ? 0 : 700 }}>
						{#if m.kind === 'video' && m.video}
							<video
								class="media"
								class:push={!reduced}
								src={m.video.src}
								poster={m.video.poster ?? undefined}
								muted
								loop
								playsinline
								preload="metadata"
								aria-label={m.alt}
								style:object-position={m.video.position}
							></video>
						{:else if m.still}
							<img
								class="media"
								class:push={!paused && !reduced}
								src={m.still.src}
								srcset={m.still.srcset}
								sizes="100vw"
								alt={m.alt}
								loading={a === 0 ? 'eager' : 'lazy'}
								decoding="async"
								style:object-position={m.still.position}
							/>
						{/if}
					</div>
				{/each}
			</div>
			<div class="scrim" aria-hidden="true"></div>

			<div class="ui">
				<div class="mid-title">
					<svg class="mark" viewBox="0 0 28 28" aria-hidden="true">
						<path d="M14 3v22M3 14h22" pathLength="1" stroke-dasharray="1 1" />
					</svg>
					<p class="cap" aria-live={interacted ? 'polite' : 'off'}>
						{#key active}<span class="cap-in" data-swap={interacted ? '' : undefined}>
								{label(current, active)}
							</span>{/key}
					</p>
					<svg class="mark" viewBox="0 0 28 28" aria-hidden="true">
						<path d="M14 3v22M3 14h22" pathLength="1" stroke-dasharray="1 1" />
					</svg>
				</div>

				<div class="bottom">
					<div class="ctl ui-in" role="group" aria-label="Moment controls">
						{@render bar(count.now, count.total)}
						<button
							type="button"
							class="btn"
							aria-label="Previous moment"
							onclick={() => step(-1, true)}
						>
							<Icon name="arrow-left" size={20} />
						</button>
						<button
							type="button"
							class="btn"
							aria-label="Next moment"
							onclick={() => step(1, true)}
						>
							<Icon name="arrow-right" size={20} />
						</button>
						<button
							type="button"
							class="btn"
							aria-label={paused ? 'Play the slideshow' : 'Pause the slideshow'}
							onclick={toggle}
						>
							<Icon name={paused ? 'resume' : 'pause'} size={20} />
						</button>
					</div>
					<div class="thumbs" role="group" aria-label="Choose a moment">
						{#each feat as m, i (i)}
							<button
								type="button"
								class="thumb"
								aria-label={label(m, i)}
								aria-current={i === active ? 'true' : undefined}
								onclick={() => pick(i)}
							>
								{#if m.still}
									<img
										src={m.still.src}
										srcset={m.still.srcset}
										sizes="64px"
										alt=""
										loading="lazy"
										decoding="async"
										style:object-position={m.still.position}
									/>
								{/if}
							</button>
						{/each}
					</div>
				</div>
			</div>
		</div>

		<div class="phone">
			<!-- A scrolling region must be reachable by keyboard. -->
			<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
			<div
				class="mo-rail"
				bind:this={rail}
				role="region"
				aria-label="Moments, swipe or use the buttons"
				tabindex="0"
				onscroll={onRailScroll}
			>
				{#each all as m, i (i)}
					<figure class="ptile">
						{#if m.still}
							<img
								src={m.still.src}
								srcset={m.still.srcset}
								sizes="80vw"
								alt={m.alt}
								loading={i < 2 ? 'eager' : 'lazy'}
								decoding="async"
								style:object-position={m.still.position}
							/>
						{/if}
						<figcaption>{label(m, i)}</figcaption>
					</figure>
				{/each}
			</div>
			<div class="pctl">
				{@render bar(phoneCount.now, phoneCount.total)}
				<button
					type="button"
					class="btn"
					aria-label="Previous moment"
					onclick={() => railGo(phoneIndex - 1)}
				>
					<Icon name="arrow-left" size={20} />
				</button>
				<button
					type="button"
					class="btn"
					aria-label="Next moment"
					onclick={() => railGo(phoneIndex + 1)}
				>
					<Icon name="arrow-right" size={20} />
				</button>
			</div>
		</div>
	</section>
{:else if plan.mode === 'grid'}
	<section class="mo plain" aria-labelledby={headId}>
		<h2 class="eyebrow" id={headId}>{block.title}</h2>
		<div class="plain-grid">
			{#each plan.moments as m, i (i)}
				<figure>
					{#if m.still}
						<img
							src={m.still.src}
							srcset={m.still.srcset}
							sizes="(min-width: 768px) 30vw, 90vw"
							alt={m.alt}
							loading="lazy"
							decoding="async"
							style:object-position={m.still.position}
						/>
					{/if}
					<figcaption>{label(m, i)}</figcaption>
				</figure>
			{/each}
		</div>
	</section>
{/if}

<style>
	.mo {
		position: relative;
		background: var(--chrome);
		color: #ffffff;
		--ar: 0.5625;
	}
	.mo :focus-visible {
		outline: 3px solid #ffffff;
		outline-offset: 3px;
	}
	.eyebrow {
		position: absolute;
		z-index: 4;
		top: var(--s-5);
		left: var(--s-5);
		margin: 0;
		font-family: var(--serif);
		font-size: var(--t-lg);
		font-weight: 500;
		line-height: 1.2;
		color: #ffffff;
	}

	/* The stage: 100svh, the arrival grid under the featured view and its words. */
	.stage {
		position: relative;
		display: none;
		height: 100svh;
		min-height: 600px;
		overflow: hidden;
		container-type: size;
		--gap: 2cqw;
		--tw: calc((100cqw - 4 * var(--gap)) / 5);
		--th: calc(var(--tw) * var(--ar));
	}
	@media (min-width: 768px) {
		.stage {
			display: block;
		}
		.phone {
			display: none;
		}
	}
	.grid {
		position: absolute;
		inset: 0;
		display: flex;
		gap: var(--gap);
		z-index: 1;
	}
	.col {
		position: relative;
		flex: 0 0 var(--tw);
		display: flex;
		flex-direction: column;
		gap: var(--gap);
		margin-top: calc(50cqh - (var(--mid) * (var(--th) + var(--gap)) + var(--th) / 2));
		will-change: transform;
	}
	.col[data-odd='1'] {
		margin-top: calc(
			50cqh - (var(--mid) * (var(--th) + var(--gap)) + var(--th) / 2) + (var(--th) + var(--gap)) / 2
		);
	}
	.col.mid {
		z-index: 3;
	}
	.tile {
		position: relative;
		flex: 0 0 auto;
		height: var(--th);
		overflow: hidden;
		border-radius: 6px;
		background: rgb(255 255 255 / 0.1);
	}
	.tile[data-centre] {
		z-index: 3;
		will-change: transform;
	}
	.tile img {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: cover;
	}

	.feat {
		position: absolute;
		inset: 0;
		z-index: 2;
		background: var(--chrome);
	}
	.mo:is([data-phase='pre'], [data-phase='arriving']) .feat,
	.mo:is([data-phase='pre'], [data-phase='arriving']) .scrim {
		visibility: hidden;
	}
	.layer {
		position: absolute;
		inset: 0;
		overflow: hidden;
	}
	.media {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: cover;
		transform: scale(1.04);
	}
	.media.push {
		animation: push 14s linear forwards;
	}
	@keyframes push {
		from {
			transform: scale(1.04);
		}
		to {
			transform: scale(1.1);
		}
	}
	/* A legibility scrim over the picture so the white words always read. */
	.scrim {
		position: absolute;
		inset: 0;
		z-index: 3;
		pointer-events: none;
		background: linear-gradient(
			to top,
			rgb(3 14 38 / 0.82),
			rgb(3 14 38 / 0.6) 30%,
			rgb(3 14 38 / 0.25) 60%,
			rgb(3 14 38 / 0.3)
		);
	}
	.ui {
		position: absolute;
		inset: 0;
		z-index: 4;
		display: grid;
		grid-template-rows: 1fr auto;
		padding: var(--s-5);
		/* Clear of the floating Dock. */
		padding-bottom: calc(var(--dock-h, 64px) + 28px);
		pointer-events: none;
	}
	.ui > * {
		pointer-events: auto;
	}
	.mid-title {
		position: absolute;
		left: var(--s-5);
		right: var(--s-5);
		/* About 22% up from the bottom, never lower than the controls. */
		bottom: max(22%, calc(var(--dock-h, 64px) + 28px + 44px + 40px));
		display: flex;
		align-items: center;
		justify-content: center;
		gap: clamp(1rem, 4vw, 4rem);
		pointer-events: none;
	}
	.cap {
		margin: 0;
		overflow: hidden;
		width: max-content;
		max-width: min(36ch, 80vw);
		padding-bottom: 0.1em;
		font-family: var(--sans);
		font-size: clamp(1.25rem, 1rem + 1vw, 2rem);
		font-weight: 600;
		line-height: 1.25;
		text-align: center;
		text-wrap: balance;
		color: #ffffff;
	}
	.cap-in {
		display: -webkit-box;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.cap-in[data-swap] {
		animation: cap-in 520ms var(--ease-out) both;
	}
	@keyframes cap-in {
		from {
			opacity: 0;
			transform: translateY(18px);
		}
	}
	.mark {
		flex: none;
		width: clamp(20px, 2.2vw, 30px);
		height: clamp(20px, 2.2vw, 30px);
	}
	.mark path {
		fill: none;
		stroke: #ffffff;
		stroke-width: 1.8;
		stroke-linecap: round;
	}
	.bottom {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-end;
		justify-content: space-between;
		gap: var(--s-4);
	}
	.ctl,
	.pctl {
		display: flex;
		align-items: center;
		gap: var(--s-2);
	}
	.btn {
		display: inline-grid;
		place-items: center;
		width: 44px;
		height: 44px;
		border: 1px solid rgb(255 255 255 / 0.55);
		border-radius: var(--r-pill);
		background: rgb(3 14 38 / 0.35);
		color: #ffffff;
		cursor: pointer;
		transition:
			background var(--dur-2) var(--ease-out),
			transform var(--dur-1) var(--ease-out);
	}
	@media (hover: hover) {
		.btn:hover {
			background: rgb(255 255 255 / 0.22);
		}
	}
	.btn:active {
		transform: scale(0.95);
	}
	.count {
		display: inline-flex;
		align-items: center;
		gap: 0.6rem;
		margin-right: var(--s-3);
		font-variant-numeric: tabular-nums;
		font-size: var(--t-md);
		font-weight: 700;
		line-height: 1;
	}
	.roll {
		display: block;
		height: 1em;
		overflow: hidden;
		text-align: right;
	}
	.digits {
		display: block;
		transition: transform 520ms var(--ease-out);
	}
	.digits > span {
		display: block;
		height: 1em;
	}
	.bar-line {
		width: 1.6rem;
		height: 2px;
		background: currentColor;
	}
	.thumbs {
		display: flex;
		gap: var(--s-2);
		max-width: 100%;
		padding: 4px;
		overflow-x: auto;
	}
	.thumb {
		position: relative;
		flex: none;
		width: 64px;
		height: 44px;
		padding: 0;
		overflow: hidden;
		border: 0;
		border-radius: 6px;
		background: rgb(255 255 255 / 0.15);
		cursor: pointer;
		opacity: 0.7;
		transition:
			opacity var(--dur-2) var(--ease-out),
			outline-color var(--dur-2);
	}
	.thumb img {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: cover;
	}
	.thumb[aria-current='true'] {
		opacity: 1;
		outline: 2px solid #ffffff;
		outline-offset: 2px;
	}
	@media (hover: hover) {
		.thumb:hover {
			opacity: 1;
		}
	}

	/* Phones: portrait tiles that snap-scroll sideways. */
	.phone {
		padding: calc(var(--s-5) * 2 + 1rem) 0 var(--dock-clear, 120px);
	}
	.mo-rail {
		display: flex;
		gap: var(--s-3);
		padding: 0 10vw var(--s-3);
		overflow-x: auto;
		scroll-snap-type: x mandatory;
		scrollbar-width: none;
	}
	.mo-rail::-webkit-scrollbar {
		display: none;
	}
	.ptile {
		position: relative;
		flex: 0 0 80vw;
		margin: 0;
		aspect-ratio: 4 / 5;
		overflow: hidden;
		border-radius: var(--r-md);
		background: rgb(255 255 255 / 0.1);
		scroll-snap-align: center;
	}
	.ptile img {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: cover;
	}
	.ptile figcaption {
		position: absolute;
		inset: auto 0 0 0;
		padding: var(--s-6) var(--s-4) var(--s-4);
		font-family: var(--serif);
		font-size: var(--t-xl);
		line-height: 1.15;
		color: #ffffff;
		background: linear-gradient(to top, rgb(3 14 38 / 0.8), transparent);
	}
	.pctl {
		padding: var(--s-3) 10vw 0;
	}

	/* Fewer than five: a plain grid of what there is. */
	.plain {
		padding: calc(var(--s-5) * 2 + 1rem) var(--gutter) var(--s-8);
	}
	.plain-grid {
		display: grid;
		gap: var(--s-4);
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 260px), 1fr));
		max-width: var(--public-max);
		margin-inline: auto;
	}
	.plain figure {
		margin: 0;
	}
	.plain img {
		display: block;
		width: 100%;
		aspect-ratio: 4 / 3;
		object-fit: cover;
		border-radius: var(--r-md);
	}
	.plain figcaption {
		padding-top: var(--s-2);
		font-size: var(--t-sm);
		color: rgb(255 255 255 / 0.9);
	}

	@media (prefers-reduced-motion: reduce) {
		.media.push,
		.cap-in[data-swap] {
			animation: none;
		}
		.digits,
		.btn,
		.thumb {
			transition: none;
		}
		.media {
			transform: none;
		}
	}
</style>
