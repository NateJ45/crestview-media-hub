<script lang="ts">
	// The jobs as a story (public redesign, elevated 2026-11-30). One list in the markup, six
	// chapters, readable with no script. Three layouts from the same list:
	//  - Desktop with motion allowed ("enhanced", set in onMount): ONE sticky stage inside a tall
	//    track. A narrow text column for the current job, one large rounded panel, and a column
	//    of six thumbnails. Scroll progress picks the job; the next thumbnail opens into the panel
	//    (a clip-path from its rectangle to the panel's). Nothing is pinned or snapped: the stage
	//    is CSS sticky and the page scrolls as the browser wants.
	//  - Desktop with reduced motion (or no script): six plain chapters stacked, alternating.
	//  - Below 1024px: a swipe row of cards with Previous and Next.
	// Only the current job's clip plays. Every job's words stay in the DOM in all modes.
	import { onMount, tick } from 'svelte';
	import { page } from '$app/state';
	import { resolvePhoto } from '#lib/blocks/photos.js';
	import { anchorOffset, clampIndex, jobFromHash, jobIndexAt } from '#lib/blocks/job-story.js';
	import type { JobCardsBlock } from '#lib/blocks/types.js';
	import { pickVideo } from '#lib/blocks/videos.js';
	import Icon from '#lib/components/Icon.svelte';
	import JobEdit from './JobEdit.svelte';
	import PhotoPlaceholder from '#lib/components/PhotoPlaceholder.svelte';
	import Button from '#lib/components/ui/Button.svelte';
	import { jobs as allJobs } from '#lib/content/hub.js';
	import { tryHref } from '#lib/content/involved.js';
	import { jobIcon } from '#lib/content/jobs.js';

	let { block }: { block: JobCardsBlock } = $props();
	const headId = $derived(`${block.id}-h`);
	const teamOf = (key: string) => allJobs.find((j) => j.key === key)?.team;

	let current = $state(0);
	let phone = $state(false);
	let reduce = $state(false);
	let mounted = $state(false);
	const enhanced = $derived(mounted && !phone && !reduce);
	// The visitor's choice per clip; until they choose, reduced motion or Save-Data holds all.
	let choice = $state<Record<string, boolean>>({});
	let held = $state(false);
	const visible = new Set<string>();
	let row = $state<HTMLElement>();
	let track = $state<HTMLElement>();
	let stage = $state<HTMLElement>();
	const thumbs: HTMLButtonElement[] = [];
	const total = $derived(block.jobs.length);

	const video = (ref: string | undefined) => pickVideo(ref, page.data.libraryVideos);
	const isPaused = (key: string) => choice[key] ?? held;

	function shouldPlay(key: string) {
		if (isPaused(key) || !visible.has(key)) return false;
		return !enhanced || block.jobs[current]?.key === key;
	}
	function syncClip(key: string) {
		const v = document.querySelector<HTMLVideoElement>(`#${block.id} video[data-clip="${key}"]`);
		if (!v) return;
		if (shouldPlay(key)) v.play().catch(() => {});
		else v.pause();
	}
	function toggle(key: string) {
		choice[key] = !isPaused(key);
		syncClip(key);
	}

	// ---- Scroll position <-> current job (enhanced desktop) ----
	let lockUntil = 0;
	let lockTimer: ReturnType<typeof setTimeout> | undefined;
	let raf = 0;

	function metrics() {
		const t = track!.getBoundingClientRect();
		const top = parseFloat(getComputedStyle(stage!).top) || 0;
		return {
			offset: top - t.top,
			scrollable: track!.offsetHeight - stage!.offsetHeight,
			trackTop: t.top + scrollY,
			top
		};
	}
	function syncFromScroll() {
		if (!enhanced || !track || !stage) return;
		const m = metrics();
		current = jobIndexAt(m.offset, m.scrollable, total);
	}
	function onScroll() {
		if (raf || performance.now() < lockUntil) return;
		raf = requestAnimationFrame(() => {
			raf = 0;
			if (performance.now() >= lockUntil) syncFromScroll();
		});
	}
	function scrollToJob(i: number, smooth: boolean) {
		const m = metrics();
		current = i;
		// While the page glides there, scroll does not re-pick (no flicker through the jobs between).
		lockUntil = performance.now() + (smooth ? 900 : 60);
		clearTimeout(lockTimer);
		lockTimer = setTimeout(syncFromScroll, smooth ? 950 : 100);
		scrollTo({
			top: m.trackTop - m.top + anchorOffset(i, total, m.scrollable),
			behavior: smooth ? 'smooth' : 'auto'
		});
	}

	function go(i: number) {
		const n = clampIndex(i, total);
		if (enhanced && track && stage) {
			scrollToJob(n, !matchMedia('(prefers-reduced-motion: reduce)').matches);
			return;
		}
		const li = row?.children[n] as HTMLElement | undefined;
		li?.scrollIntoView({
			behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
			inline: 'start',
			block: 'nearest'
		});
		current = n;
	}
	function onRowKey(e: KeyboardEvent) {
		if (!phone) return;
		if (e.key === 'ArrowRight') {
			e.preventDefault();
			go(current + 1);
		} else if (e.key === 'ArrowLeft') {
			e.preventDefault();
			go(current - 1);
		}
	}
	function onThumbKey(e: KeyboardEvent) {
		const k = e.key;
		let n = -1;
		if (k === 'ArrowDown' || k === 'ArrowRight') n = current + 1;
		else if (k === 'ArrowUp' || k === 'ArrowLeft') n = current - 1;
		else if (k === 'Home') n = 0;
		else if (k === 'End') n = total - 1;
		if (n < 0 && k !== 'Home') return;
		e.preventDefault();
		n = clampIndex(n, total);
		go(n);
		thumbs[n]?.focus({ preventScroll: true });
	}
	function applyHash(smooth: boolean) {
		const i = jobFromHash(
			location.hash,
			block.jobs.map((j) => j.key)
		);
		if (i >= 0 && enhanced && track && stage) scrollToJob(i, smooth);
	}

	// ---- Effects: which clip plays, what is reachable by keyboard ----
	$effect(() => {
		void current;
		void enhanced;
		for (const j of block.jobs) syncClip(j.key);
		// Off-stage chapters stay readable but are not tab stops.
		const lis = document.querySelectorAll<HTMLElement>(`#${block.id} .chapter`);
		lis.forEach((li, i) => {
			const hide = enhanced && i !== current;
			li.querySelectorAll<HTMLElement>('a, button').forEach((el) => {
				if (hide) el.setAttribute('tabindex', '-1');
				else el.removeAttribute('tabindex');
			});
		});
	});

	// The next thumbnail opens into the panel: a clip-path from its rectangle to the panel's.
	let shown = 0;
	$effect(() => {
		const i = current;
		const on = enhanced;
		if (!on) {
			shown = i;
			return;
		}
		if (i === shown) return;
		shown = i;
		const panel = document.querySelector<HTMLElement>(
			`#${block.id} .chapter:nth-child(${i + 1}) .media`
		);
		const thumb = thumbs[i];
		if (!panel || !thumb || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
		const p = panel.getBoundingClientRect();
		const t = thumb.querySelector('.tmb')?.getBoundingClientRect() ?? thumb.getBoundingClientRect();
		if (!p.width || !p.height) return;
		const r = parseFloat(getComputedStyle(panel).borderTopLeftRadius) || 28;
		const px = (n: number) => `${Math.max(0, Math.round(n))}px`;
		const from = `inset(${px(t.top - p.top)} ${px(p.right - t.right)} ${px(p.bottom - t.bottom)} ${px(t.left - p.left)} round 12px)`;
		const to = `inset(0px 0px 0px 0px round ${r}px)`;
		panel.animate([{ clipPath: from }, { clipPath: to }], {
			duration: 620,
			easing: 'cubic-bezier(0.22, 1, 0.36, 1)'
		});
	});

	onMount(() => {
		const nav = navigator as Navigator & { connection?: { saveData?: boolean } };
		const rm = matchMedia('(prefers-reduced-motion: reduce)');
		held = rm.matches || !!nav.connection?.saveData;
		reduce = rm.matches;

		const mq = matchMedia('(max-width: 1023.98px)');
		phone = mq.matches;
		mounted = true;

		// Which clip is on screen (a row card clipped by the row counts as off screen).
		const media = new IntersectionObserver(
			(entries) => {
				for (const e of entries) {
					const key = (e.target as HTMLElement).dataset.key ?? '';
					if (e.isIntersecting) visible.add(key);
					else visible.delete(key);
					syncClip(key);
				}
			},
			{ threshold: 0.5 }
		);
		document
			.querySelectorAll<HTMLElement>(`#${block.id} [data-clipbox]`)
			.forEach((el) => media.observe(el));

		// Phone: the card in the row is the current job.
		let io: IntersectionObserver | undefined;
		function watch() {
			phone = mq.matches;
			reduce = rm.matches;
			io?.disconnect();
			io = undefined;
			if (phone && row) {
				io = new IntersectionObserver(
					(entries) => {
						for (const e of entries) {
							if (e.isIntersecting) current = Number((e.target as HTMLElement).dataset.i);
						}
					},
					{ root: row, threshold: 0.6 }
				);
				document
					.querySelectorAll<HTMLElement>(`#${block.id} [data-chapter]`)
					.forEach((el) => io!.observe(el));
			}
			tick().then(syncFromScroll);
		}
		watch();
		mq.addEventListener('change', watch);
		rm.addEventListener('change', watch);
		const onHash = () => applyHash(true);
		addEventListener('hashchange', onHash);
		addEventListener('scroll', onScroll, { passive: true });
		addEventListener('resize', onScroll, { passive: true });
		tick().then(() => applyHash(false));

		return () => {
			mq.removeEventListener('change', watch);
			rm.removeEventListener('change', watch);
			removeEventListener('hashchange', onHash);
			removeEventListener('scroll', onScroll);
			removeEventListener('resize', onScroll);
			cancelAnimationFrame(raf);
			clearTimeout(lockTimer);
			media.disconnect();
			io?.disconnect();
		};
	});
</script>

<section class="story" id={block.id} aria-labelledby={headId}>
	<div class="top">
		<h2 class="pub-display-2" id={headId}>{block.title}</h2>
		{#if block.lede}<p class="lede">{block.lede}</p>{/if}
		{#if block.link}<a class="more" href={block.link.href}>{block.link.label}</a>{/if}
	</div>

	<div class="track" bind:this={track} style:--n={total}>
		<div class="stage" bind:this={stage}>
			<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
			<ul
				class="chapters"
				bind:this={row}
				aria-label="The jobs, one after another"
				tabindex={phone ? 0 : undefined}
				onkeydown={onRowKey}
			>
				{#each block.jobs as job, i (job.key)}
					{@const clip = video(job.clip)}
					<li
						class="chapter"
						class:cur={i === current}
						id="job-{job.key}"
						data-chapter
						data-i={i}
						style:--c="var(--{job.key})"
						aria-label={job.name}
					>
						<div class="media" data-clipbox data-key={job.key}>
							<PhotoPlaceholder
								tone={job.key}
								icon={jobIcon[job.key]}
								photo={resolvePhoto(job.photo, page.data.libraryPhotos)}
								sizes="(min-width: 1024px) 60vw, 84vw"
							/>
							{#if clip}
								<video
									data-clip={job.key}
									muted
									playsinline
									loop
									preload="none"
									poster={clip.poster}
									aria-hidden="true"
									tabindex="-1"
								>
									<source src={clip.src} type="video/mp4" />
								</video>
								<button
									type="button"
									class="pp"
									aria-label={isPaused(job.key)
										? `Play the ${job.name} clip`
										: `Pause the ${job.name} clip`}
									onclick={() => toggle(job.key)}
								>
									<Icon name={isPaused(job.key) ? 'play' : 'pause'} size={18} />
								</button>
							{/if}
						</div>

						<div class="words">
							<h3 class="head">
								<span class="bar" aria-hidden="true"></span>
								<Icon name={jobIcon[job.key]} size={28} />
								<span class="nm">{job.name}</span>
							</h3>

							<dl class="facts">
								{#if job.text}
									<div>
										<dt>What you do</dt>
										<dd>{job.text}</dd>
									</div>
								{/if}
								{#if job.why}
									<div>
										<dt>Why it matters</dt>
										<dd>{job.why}</dd>
									</div>
								{/if}
								{#if job.learn}
									<div>
										<dt>How long to learn</dt>
										<dd>{job.learn}</dd>
									</div>
								{/if}
								{#if job.time}
									<div>
										<dt>What a Sunday asks</dt>
										<dd>{job.time}</dd>
									</div>
								{/if}
							</dl>

							<div class="act">
								<Button href="{tryHref}?job={job.key}" iconEnd="arrow-right">Try {job.name}</Button>
								<JobEdit jobKey={job.key} />
								{#if teamOf(job.key) === 'creative'}
									<a class="meet" href="/creative">Meet the Creative team</a>
								{/if}
							</div>
						</div>
					</li>
				{/each}
			</ul>

			<div class="rail">
				<nav class="thumbs" aria-label="Choose a job">
					<ol>
						{#each block.jobs as job, i (job.key)}
							<li>
								<button
									type="button"
									class="thumb"
									class:on={i === current}
									aria-current={i === current ? 'true' : undefined}
									style:--c="var(--{job.key})"
									bind:this={thumbs[i]}
									onclick={() => go(i)}
									onkeydown={onThumbKey}
								>
									<span class="tmb" aria-hidden="true">
										<PhotoPlaceholder
											tone={job.key}
											icon={jobIcon[job.key]}
											photo={resolvePhoto(job.photo, page.data.libraryPhotos)}
											sizes="120px"
										/>
									</span>
									<span class="lbl">{job.name}</span>
								</button>
							</li>
						{/each}
					</ol>
				</nav>

				<div class="pager">
					<span class="count" aria-live="polite">{current + 1} / {total}</span>
					<button
						type="button"
						class="step"
						aria-label="Previous job"
						disabled={current === 0}
						onclick={() => go(current - 1)}
					>
						<Icon name="arrow-left" size={20} />
					</button>
					<button
						type="button"
						class="step"
						aria-label="Next job"
						disabled={current >= total - 1}
						onclick={() => go(current + 1)}
					>
						<Icon name="arrow-right" size={20} />
					</button>
				</div>
			</div>
		</div>
	</div>
</section>

<style>
	.story {
		position: relative;
		isolation: isolate;
		padding-block: var(--pub-section);
		scroll-margin-top: var(--pub-anchor);
		display: grid;
		gap: var(--pub-stack-2);
		color: var(--pub-ink);
	}
	.story::before {
		content: '';
		position: absolute;
		z-index: -1;
		inset: 0 calc(50% - 50vw);
		background: var(--pub-tint);
	}
	.top {
		display: grid;
		gap: var(--pub-stack-1);
		max-width: 48rem;
		min-width: 0;
	}
	.top h2 {
		overflow-wrap: break-word;
	}
	.lede {
		margin: 0;
		font-size: var(--pub-lede);
		line-height: var(--lh-body);
		color: var(--ink2);
	}
	.more,
	.meet {
		justify-self: start;
		font-weight: var(--w-semi);
		color: var(--pub-ink);
		text-underline-offset: 0.2em;
	}
	.more:focus-visible,
	.meet:focus-visible,
	.thumb:focus-visible .tmb,
	.pp:focus-visible,
	.step:focus-visible,
	.chapters:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 3px;
	}
	.track,
	.stage {
		min-width: 0;
	}

	/* ---------- Phone: a swipe row, the next card peeking ---------- */
	.chapters {
		list-style: none;
		margin: 0 calc(50% - 50vw);
		padding: 0 calc(50vw - 50%) var(--s-2);
		display: flex;
		gap: var(--s-3);
		overflow-x: auto;
		scroll-snap-type: x mandatory;
		scroll-padding-inline: calc(50vw - 50%);
		overscroll-behavior-x: contain;
		scrollbar-width: none;
	}
	.chapters::-webkit-scrollbar {
		display: none;
	}
	.chapter {
		flex: none;
		width: min(84vw, 360px);
		scroll-snap-align: start;
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		align-content: start;
		gap: var(--s-3);
		scroll-margin-top: var(--pub-anchor);
		min-width: 0;
	}
	/* The name sits over the picture's lower edge: both in grid cell 1/1. */
	.media {
		grid-area: 1 / 1;
		position: relative;
		aspect-ratio: 4 / 5;
		overflow: hidden;
		border-radius: var(--r-xl);
		background: var(--sf2);
	}
	.media :global(.photo),
	.media :global(.ph),
	.media video {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		border-radius: 0;
		object-fit: cover;
	}
	.media::after {
		content: '';
		position: absolute;
		inset: 45% 0 0;
		background: linear-gradient(
			to top,
			color-mix(in srgb, var(--black) 72%, transparent),
			transparent
		);
		pointer-events: none;
	}
	.words {
		display: contents;
	}
	.head {
		grid-area: 1 / 1;
		align-self: end;
		position: relative;
		z-index: 1;
		display: flex;
		align-items: center;
		gap: var(--s-2);
		padding: var(--s-4);
		margin: 0;
		font-family: var(--sans);
		font-size: var(--pub-statement);
		font-weight: var(--w-medium);
		line-height: var(--lh-tight);
		letter-spacing: var(--track-tight);
		color: var(--white);
		min-width: 0;
		overflow-wrap: anywhere;
		pointer-events: none;
	}
	.head :global(svg) {
		flex: none;
	}
	.bar {
		position: absolute;
		left: 0;
		right: 0;
		bottom: 0;
		height: 6px;
		background: var(--c);
	}
	.pp {
		position: absolute;
		z-index: 2;
		top: var(--s-2);
		right: var(--s-2);
		display: grid;
		place-items: center;
		width: 40px;
		height: 40px;
		padding: 0;
		border: 0;
		border-radius: 50%;
		color: var(--white);
		background: color-mix(in srgb, var(--black) 60%, transparent);
		cursor: pointer;
	}
	.facts {
		margin: 0;
		display: grid;
		gap: 0;
	}
	.facts > div {
		display: grid;
		gap: var(--s-h);
		padding-block: var(--s-2);
		border-top: 1px solid var(--pub-rule);
	}
	dt {
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		color: var(--pub-quiet);
	}
	dd {
		margin: 0;
		font-size: var(--pub-lede);
		line-height: var(--lh-body);
		overflow-wrap: break-word;
	}
	.act {
		display: grid;
		justify-items: start;
		gap: var(--s-3);
	}
	.rail {
		display: block;
		margin-top: var(--s-3);
	}
	.thumbs {
		display: none;
	}
	.pager {
		display: flex;
		align-items: center;
		gap: var(--s-2);
	}
	.count {
		margin-right: auto;
		font-weight: var(--w-semi);
		font-variant-numeric: tabular-nums;
	}
	.step {
		display: grid;
		place-items: center;
		width: 40px;
		height: 40px;
		padding: 0;
		border: 0;
		border-radius: 50%;
		color: var(--pub-ink);
		background: var(--sf);
		box-shadow: 0 0 0 1px var(--pub-rule); /* raw-ok: ring or edge in a per-element colour or width; no ring token takes a colour (reported for wave 2) */
		cursor: pointer;
	}
	.step:disabled {
		opacity: 0.45;
		cursor: default;
	}
	@media (pointer: coarse) {
		.step,
		.pp {
			width: 44px;
			height: 44px;
		}
		.more,
		.meet {
			display: inline-flex;
			align-items: center;
			min-height: 44px;
		}
	}

	/* ---------- Desktop, plain (no script or reduced motion): six chapters, alternating ---------- */
	@media (min-width: 1024px) {
		.story {
			gap: var(--pub-stack-3);
		}
		.rail {
			display: none;
		}
		.chapters {
			margin: 0;
			padding: 0;
			display: grid;
			gap: var(--s-12);
			overflow: visible;
			scroll-snap-type: none;
		}
		.chapter {
			width: auto;
			scroll-snap-align: none;
			grid-template-columns: minmax(0, 7fr) minmax(0, 5fr);
			gap: var(--s-8);
			align-items: center;
		}
		:global(html:not(.js)) .story .chapter:nth-child(even),
		:global(html.calm) .story .chapter:nth-child(even) {
			grid-template-columns: minmax(0, 5fr) minmax(0, 7fr);
		}
		:global(html:not(.js)) .story .chapter:nth-child(even) .media,
		:global(html.calm) .story .chapter:nth-child(even) .media {
			order: 2;
		}
		.media {
			grid-area: auto;
			aspect-ratio: 16 / 10;
			width: 100%;
		}
		.media::after {
			display: none;
		}
		.words {
			display: grid;
			gap: var(--s-4);
			align-content: center;
			min-width: 0;
		}
		.head {
			grid-area: auto;
			padding: 0;
			color: var(--pub-ink);
			pointer-events: auto;
		}
		.bar {
			position: static;
			flex: none;
			width: 2rem;
			height: 6px;
			border-radius: var(--r-hair);
		}

		/* ---------- Desktop, enhanced: one sticky stage ---------- */
		:global(html.js:not(.calm)) .story .track {
			--stage-h: max(34rem, calc(100svh - var(--sticky-top) - var(--s-4)));
			height: calc(var(--stage-h) + var(--n) * 60vh);
		}
		:global(html.js:not(.calm)) .story .stage {
			position: sticky;
			top: var(--sticky-top);
			height: var(--stage-h);
			display: grid;
			grid-template-columns: minmax(0, 1fr) 7rem;
			gap: var(--s-6);
			align-items: center;
		}
		:global(html.js:not(.calm)) .story .chapters {
			height: 100%;
			gap: 0;
			align-items: stretch;
		}
		:global(html.js:not(.calm)) .story .chapter {
			grid-area: 1 / 1;
			position: relative;
			grid-template-columns: minmax(0, 4fr) minmax(0, 7fr);
			gap: var(--s-8);
			pointer-events: none;
		}
		:global(html.js:not(.calm)) .story .chapter.cur {
			z-index: 2;
			pointer-events: auto;
		}
		:global(html.js:not(.calm)) .story .media {
			order: 2;
			max-height: var(--stage-h);
			opacity: 0;
			/* The old panel stays under the new one while it opens, then goes. */
			transition: opacity 0s linear var(--dur-3);
		}
		:global(html.js:not(.calm)) .story .chapter.cur .media {
			opacity: 1;
			transition: none;
		}
		:global(html.js:not(.calm)) .story .words {
			order: 1;
			opacity: 0;
			transform: translateY(14px);
			transition:
				opacity var(--dur-swap) var(--ease-out),
				transform var(--dur-swap) var(--ease-out);
		}
		:global(html.js:not(.calm)) .story .chapter.cur .words {
			opacity: 1;
			transform: none;
			transition-duration: var(--dur-3);
			transition-delay: 160ms;
		}

		:global(html.js:not(.calm)) .story .rail {
			display: grid;
			gap: var(--s-4);
			align-content: center;
			margin: 0;
		}
		:global(html.js:not(.calm)) .story .thumbs {
			display: block;
		}
		.thumbs ol {
			list-style: none;
			margin: 0;
			padding: 0;
			display: grid;
			gap: var(--s-3);
		}
		.thumb {
			display: grid;
			gap: var(--s-1);
			width: 100%;
			padding: 0;
			border: 0;
			background: none;
			text-align: left;
			font: inherit;
			font-size: var(--t-sm);
			line-height: var(--lh-head);
			color: var(--pub-quiet);
			cursor: pointer;
		}
		.tmb {
			position: relative;
			display: block;
			aspect-ratio: 4 / 3;
			overflow: hidden;
			border-radius: var(--r-lg);
			background: var(--sf2);
			transition:
				transform var(--dur-2) var(--ease-out),
				box-shadow var(--dur-2) var(--ease-out);
		}
		.tmb :global(.photo),
		.tmb :global(.ph) {
			position: absolute;
			inset: 0;
			width: 100%;
			height: 100%;
			border-radius: 0;
			object-fit: cover;
		}
		.thumb:hover .tmb {
			transform: scale(1.03);
		}
		.thumb.on .tmb {
			transform: scale(1.07);
			box-shadow: /* raw-ok: ring or edge in a per-element colour or width; no ring token takes a colour (reported for wave 2) */
				0 0 0 2px var(--pub-tint),
				0 0 0 5px var(--c);
		}
		.thumb.on .lbl {
			color: var(--pub-ink);
			font-weight: var(--w-semi);
		}
		:global(html.js:not(.calm)) .story .pager {
			justify-content: space-between;
		}
		:global(html.js:not(.calm)) .story .count {
			margin-right: 0;
		}
	}
	@media (min-width: 1024px) and (max-height: 800px) {
		dd {
			font-size: var(--t-base);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.tmb,
		.words,
		.media {
			transition: none;
		}
	}
</style>
