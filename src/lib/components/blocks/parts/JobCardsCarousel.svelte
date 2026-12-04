<script lang="ts">
	// The jobs as a title carousel (polish round, stream 3, 2026-12-02): one screen, no scroll
	// track. A row of big job names sits under the heading with the current name centred and its
	// neighbours faded either side; pressing a name (or Previous, Next, the arrow keys, a swipe
	// on the picture) moves the row and the new job's picture opens with a wipe from the side
	// you moved to, its words rising in after it. The names are a real tab list and each job a
	// tab panel (`job-<key>`, so `#job-sound` still lands). With no script every job is drawn,
	// one after another. Reduced motion: the same layout with no movement. Only the current
	// job's clip plays, and only while the section is half on screen. Each job's picture carries
	// a drawn phone rising out of its lower right corner (2026-12-03): that job's This Sunday
	// screen in the hub, its colour, arrive time and checklist (`PreviewJob`, placeholder data
	// only). It takes no pointer, so the swipe on the picture still works. Wave 2.7 (2026-12-03):
	// the time a job asks (`job.time`) is a chip under the name, and on phones the "Try" button
	// follows "What you do" (CSS `order` under 720px; the DOM keeps name, facts, button), so it is
	// one short scroll from the name. The "What a Sunday asks" row stays for screen readers and is
	// only visually hidden on phones, where the chip says it.
	import { onMount, tick } from 'svelte';
	import { page } from '$app/state';
	import { revealFrom, stripShift, swipeStep, wrapIndex } from '#lib/blocks/job-carousel.js';
	import { jobFromHash } from '#lib/blocks/job-story.js';
	import { resolvePhoto } from '#lib/blocks/photos.js';
	import type { JobCardsBlock } from '#lib/blocks/types.js';
	import { pickVideo } from '#lib/blocks/videos.js';
	import Icon from '#lib/components/Icon.svelte';
	import PhotoPlaceholder from '#lib/components/PhotoPlaceholder.svelte';
	import DeviceFrame from '#lib/components/public/DeviceFrame.svelte';
	import PreviewJob from '#lib/components/public/preview/PreviewJob.svelte';
	import Button from '#lib/components/ui/Button.svelte';
	import { jobs as allJobs } from '#lib/content/hub.js';
	import { tryHref } from '#lib/content/involved.js';
	import { jobIcon } from '#lib/content/jobs.js';
	import JobEdit from './JobEdit.svelte';

	let { block }: { block: JobCardsBlock } = $props();
	const headId = $derived(`${block.id}-h`);
	const total = $derived(block.jobs.length);
	const teamOf = (key: string) => allJobs.find((j) => j.key === key)?.team;
	const video = (ref: string | undefined) => pickVideo(ref, page.data.libraryVideos);

	let current = $state(0);
	let dir = 1;
	let shift = $state(0);
	let ready = $state(false);
	let inView = $state(false);
	let held = $state(false);
	let choice = $state<Record<string, boolean>>({});
	let win = $state<HTMLElement>();
	let row = $state<HTMLElement>();
	let root = $state<HTMLElement>();
	const tabs: HTMLButtonElement[] = [];
	const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
	const isPaused = (key: string) => choice[key] ?? held;

	function centre() {
		if (!win || !row) return;
		const kids = tabs.filter(Boolean);
		shift = stripShift(
			kids.map((k) => k.offsetLeft),
			kids.map((k) => k.offsetWidth),
			current,
			win.clientWidth
		);
	}

	function go(i: number, focus = false) {
		const n = wrapIndex(i, total);
		if (n === current) return;
		dir = i > current ? 1 : -1;
		current = n;
		if (focus) tabs[n]?.focus({ preventScroll: true });
	}

	function onTabKey(e: KeyboardEvent) {
		const k = e.key;
		const to =
			k === 'ArrowRight'
				? current + 1
				: k === 'ArrowLeft'
					? current - 1
					: k === 'Home'
						? 0
						: k === 'End'
							? total - 1
							: null;
		if (to === null) return;
		e.preventDefault();
		go(to, true);
	}

	// A sideways swipe on the picture is an extra: the names and the buttons do the same.
	let start: { x: number; y: number } | null = null;
	function onDown(e: PointerEvent) {
		if (e.pointerType === 'mouse') return;
		start = { x: e.clientX, y: e.clientY };
	}
	function onUp(e: PointerEvent) {
		if (!start) return;
		const s = swipeStep(e.clientX - start.x, e.clientY - start.y);
		start = null;
		if (s) go(current + s);
	}

	function syncClips() {
		if (!root) return;
		root.querySelectorAll<HTMLVideoElement>('video[data-clip]').forEach((v) => {
			const key = v.dataset.clip ?? '';
			const i = block.jobs.findIndex((j) => j.key === key);
			if (i === current && inView && !isPaused(key)) v.play().catch(() => {});
			else v.pause();
		});
	}
	function toggle(key: string) {
		choice[key] = !isPaused(key);
		syncClips();
	}

	// The row follows the current name; the picture and words of the new job arrive.
	let shown = -1;
	$effect(() => {
		const i = current;
		void ready;
		centre();
		syncClips();
		if (!ready) return;
		if (shown === -1 || shown === i) {
			shown = i;
			return;
		}
		shown = i;
		if (calm() || !root) return;
		tick().then(() => {
			const panel = root?.querySelector<HTMLElement>(`[data-panel="${i}"]`);
			const media = panel?.querySelector<HTMLElement>('.media');
			const img = media?.querySelector<HTMLElement>('img, .ph, video');
			const words = panel?.querySelectorAll<HTMLElement>('[data-rise]');
			media?.animate(
				[{ clipPath: revealFrom(dir) }, { clipPath: 'inset(0% 0% 0% 0% round 28px)' }],
				{
					duration: 720,
					easing: 'cubic-bezier(0.22, 1, 0.36, 1)'
				}
			);
			img?.animate([{ transform: 'scale(1.12)' }, { transform: 'scale(1)' }], {
				duration: 900,
				easing: 'cubic-bezier(0.22, 1, 0.36, 1)'
			});
			words?.forEach((w, n) =>
				w.animate(
					[
						{ opacity: 0, transform: 'translateY(14px)' },
						{ opacity: 1, transform: 'none' }
					],
					{
						duration: 420,
						delay: 120 + n * 50,
						easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
						fill: 'backwards'
					}
				)
			);
		});
	});

	onMount(() => {
		const nav = navigator as Navigator & { connection?: { saveData?: boolean } };
		held = calm() || !!nav.connection?.saveData;
		const fromHash = () => {
			const i = jobFromHash(
				location.hash,
				block.jobs.map((j) => j.key)
			);
			if (i < 0) return;
			current = i;
			tick().then(() => root?.scrollIntoView({ block: 'start' }));
		};
		fromHash();
		ready = true;
		const ro = new ResizeObserver(() => centre());
		if (win) ro.observe(win);
		document.fonts?.ready.then(centre);
		const io = new IntersectionObserver(
			([e]) => {
				inView = e.isIntersecting;
				syncClips();
			},
			{ threshold: 0.5 }
		);
		if (root) io.observe(root);
		addEventListener('hashchange', fromHash);
		return () => {
			ro.disconnect();
			io.disconnect();
			removeEventListener('hashchange', fromHash);
		};
	});
</script>

<section class="jc" class:ready id={block.id} aria-labelledby={headId} bind:this={root}>
	<div class="top">
		<h2 class="pub-display-2" id={headId}>{block.title}</h2>
		{#if block.lede}<p class="lede">{block.lede}</p>{/if}
		{#if block.link}<a class="more" href={block.link.href}>{block.link.label}</a>{/if}
	</div>

	<div class="win" bind:this={win}>
		<div
			class="names"
			role="tablist"
			aria-label="The jobs"
			bind:this={row}
			style:transform={ready ? `translateX(${shift}px)` : undefined}
		>
			{#each block.jobs as job, i (job.key)}
				<button
					type="button"
					role="tab"
					class="name"
					class:on={i === current}
					id="{block.id}-tab-{job.key}"
					aria-selected={i === current}
					aria-controls="job-{job.key}"
					tabindex={i === current ? 0 : -1}
					style:--c="var(--{job.key})"
					bind:this={tabs[i]}
					onclick={() => go(i)}
					onkeydown={onTabKey}
				>
					{job.name}
				</button>
			{/each}
		</div>
	</div>

	<div class="panels">
		{#each block.jobs as job, i (job.key)}
			{@const clip = video(job.clip)}
			<div
				class="panel"
				class:cur={i === current}
				role="tabpanel"
				id="job-{job.key}"
				data-panel={i}
				aria-labelledby="{block.id}-tab-{job.key}"
				style:--c="var(--{job.key})"
			>
				<!-- svelte-ignore a11y_no_static_element_interactions -->
				<div class="media" onpointerdown={onDown} onpointerup={onUp}>
					<PhotoPlaceholder
						tone={job.key}
						icon={jobIcon[job.key]}
						photo={resolvePhoto(job.photo, page.data.libraryPhotos)}
						sizes="(min-width: 1024px) 56vw, 92vw"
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
					<div class="jphone">
						<DeviceFrame
							label="A phone screen titled This Sunday for {job.name}: when to arrive and the job's checklist of four items, two ticked."
						>
							<PreviewJob job={job.key} name={job.name} icon={jobIcon[job.key]} />
						</DeviceFrame>
					</div>
				</div>

				<div class="words">
					<h3 class="head" data-rise>
						<span class="dot" aria-hidden="true"><Icon name={jobIcon[job.key]} size={20} /></span>
						<span>{job.name}</span>
					</h3>
					{#if job.time}
						<p class="chip" data-rise aria-hidden="true">
							<Icon name="clock" size={16} /><span>{job.time}</span>
						</p>
					{/if}
					{#if job.text}
						<dl class="facts first" data-rise>
							<div>
								<dt>What you do</dt>
								<dd>{job.text}</dd>
							</div>
						</dl>
					{/if}
					{#if job.why || job.learn || job.time}<dl class="facts rest" data-rise>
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
								<div class="asks">
									<dt>What a Sunday asks</dt>
									<dd>{job.time}</dd>
								</div>
							{/if}
						</dl>{/if}
					<div class="act" data-rise>
						<Button href="{tryHref}?job={job.key}" iconEnd="arrow-right">Try {job.name}</Button>
						<JobEdit jobKey={job.key} />
						{#if teamOf(job.key) === 'creative'}
							<a class="meet" href="/creative">Meet the Creative team</a>
						{/if}
					</div>
				</div>
			</div>
		{/each}
	</div>

	<div class="pager">
		<span class="count" aria-live="polite">{current + 1} / {total}</span>
		<button type="button" class="step" aria-label="Previous job" onclick={() => go(current - 1)}>
			<Icon name="arrow-left" size={20} />
		</button>
		<button type="button" class="step" aria-label="Next job" onclick={() => go(current + 1)}>
			<Icon name="arrow-right" size={20} />
		</button>
	</div>
</section>

<style>
	.jc {
		position: relative;
		isolation: isolate;
		padding-block: var(--pub-section);
		scroll-margin-top: var(--pub-anchor);
		display: grid;
		gap: var(--pub-stack-2);
		color: var(--pub-ink);
		min-width: 0;
	}
	.jc::before {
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
		display: inline-flex;
		align-items: center;
		min-height: 44px;
		font-weight: var(--w-semi);
		color: var(--pub-ink);
		text-underline-offset: 0.2em;
	}

	/* ---------- The row of names ---------- */
	/* The window runs the full width of the screen (a bleed inside the frame), faded at both
	   edges so the neighbours trail off. */
	.win {
		margin-inline: calc(50% - 50vw);
		overflow: hidden;
		mask-image: linear-gradient(to right, transparent, #000 14%, #000 86%, transparent);
	}
	.names {
		position: relative;
		display: flex;
		width: max-content;
		gap: clamp(var(--s-6), 4vw, var(--s-16));
		padding-inline: var(--pub-gutter);
		will-change: transform;
	}
	.ready .names {
		padding-inline: 0;
		transition: transform var(--dur-3) var(--ease-out);
	}
	.name {
		position: relative;
		flex: none;
		min-height: 44px;
		padding: 0 0 var(--s-2);
		border: 0;
		background: none;
		font-family: var(--sans);
		font-size: var(--pub-display-2);
		font-weight: var(--w-medium);
		line-height: var(--lh-tight);
		letter-spacing: var(--track-tight);
		white-space: nowrap;
		color: var(--pub-quiet);
		cursor: pointer;
		transition: color var(--dur-3) var(--ease-out);
	}
	.name::after {
		content: '';
		position: absolute;
		left: 0;
		right: 0;
		bottom: 0;
		height: 4px;
		border-radius: var(--r-hair);
		background: var(--c);
		transform: scaleX(0);
		transform-origin: left;
		transition: transform var(--dur-3) var(--ease-out);
	}
	.name.on {
		color: var(--pub-ink);
	}
	.name.on::after {
		transform: scaleX(1);
	}
	@media (hover: hover) {
		.name:not(.on):hover {
			color: color-mix(in srgb, var(--pub-ink) 70%, var(--pub-quiet));
		}
	}
	.name:focus-visible,
	.more:focus-visible,
	.meet:focus-visible,
	.pp:focus-visible,
	.step:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 3px;
	}

	/* ---------- The job ---------- */
	.panels {
		display: grid;
		gap: var(--pub-stack-3);
		min-width: 0;
	}
	/* With scripts, one job at a time (tabs); without, every job one after another. */
	:global(html.js) .panel:not(.cur) {
		display: none;
	}
	:global(html.js) .panels {
		gap: 0;
	}
	.panel {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--pub-stack-2);
		scroll-margin-top: var(--pub-anchor);
		min-width: 0;
	}
	.media {
		position: relative;
		aspect-ratio: 4 / 3;
		overflow: hidden;
		border-radius: var(--r-xl);
		background: var(--sf2);
		touch-action: pan-y;
		/* The phone sits bottom right, so the photo's own bottom-right plate stays off. */
		--osd-br: none;
	}
	.media :global(.photo),
	.media :global(.ph),
	.media :global(img),
	.media video {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		border-radius: 0;
		object-fit: cover;
	}
	/* A soft wash in the corner the phone rises from, so it reads on any picture. */
	.media:has(.jphone)::after {
		content: '';
		position: absolute;
		inset: 0;
		background: linear-gradient(
			to top left,
			color-mix(in srgb, var(--pub-stage) 60%, transparent),
			transparent 55%
		);
		pointer-events: none;
	}
	.jphone {
		--frame-w: 100%;
		position: absolute;
		z-index: 1;
		right: 6%;
		top: 30%;
		width: clamp(104px, 28%, 220px);
		pointer-events: none;
	}
	.pp {
		position: absolute;
		z-index: 2;
		top: var(--s-3);
		right: var(--s-3);
		display: grid;
		place-items: center;
		width: 44px;
		height: 44px;
		padding: 0;
		border: 0;
		border-radius: 50%;
		color: var(--white);
		background: color-mix(in srgb, var(--black) 60%, transparent);
		cursor: pointer;
	}
	.words {
		display: grid;
		align-content: start;
		gap: var(--s-4);
		min-width: 0;
	}
	.head {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		margin: 0;
		font-size: var(--t-lg, 1.25rem);
		font-weight: var(--w-semi);
		line-height: var(--lh-head);
	}
	.dot {
		display: grid;
		place-items: center;
		width: 36px;
		height: 36px;
		border-radius: 50%;
		color: var(--white);
		background: var(--c);
	}
	/* The time the job asks, said once near the name (the pill of the Sunday stack). */
	.chip {
		justify-self: start;
		display: inline-flex;
		align-items: flex-start;
		gap: var(--s-2);
		margin: 0;
		padding: var(--s-1h) var(--s-4);
		border-radius: var(--r-lg);
		background: var(--sf);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		line-height: var(--lh-head);
		min-width: 0;
	}
	.chip :global(svg) {
		flex: none;
		margin-top: var(--s-h);
		color: var(--c);
	}
	.chip span {
		display: -webkit-box;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		overflow: hidden;
	}
	.facts {
		margin: 0;
		display: grid;
	}
	/* Phones: the button comes straight after "What you do"; the rest folds under it. */
	@media (max-width: 719.98px) {
		.act {
			order: 1;
		}
		.rest {
			order: 2;
		}
		.act :global(.btn) {
			width: 100%;
			min-height: var(--btn-h-lg);
		}
		.asks {
			position: absolute;
			width: 1px;
			height: 1px;
			overflow: hidden;
			clip-path: inset(50%);
			white-space: nowrap;
		}
		/* The words inside are clipped too, so nothing measures them as text at the page edge. */
		.asks :is(dt, dd) {
			clip-path: inset(50%);
		}
	}
	.facts > div {
		display: grid;
		gap: var(--s-h);
		padding-block: var(--s-3);
		border-top: 1px solid var(--pub-rule);
	}
	dt {
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		color: var(--pub-quiet);
	}
	dd {
		margin: 0;
		font-size: var(--t-base);
		line-height: var(--lh-body);
		overflow-wrap: break-word;
	}
	.act {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-3) var(--s-4);
	}

	/* ---------- Previous and Next ---------- */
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
		width: 44px;
		height: 44px;
		padding: 0;
		border: 0;
		border-radius: 50%;
		color: var(--pub-ink);
		background: var(--sf);
		box-shadow: 0 0 0 1px var(--pub-rule); /* raw-ok: ring or edge in a per-element colour or width; no ring token takes a colour (reported for wave 2) */
		cursor: pointer;
		transition: transform var(--dur-1) var(--ease-out);
	}
	.step:active {
		transform: scale(0.94);
	}
	:global(html:not(.js)) .pager {
		display: none;
	}

	/* ---------- From 1024px: picture beside the words ---------- */
	@media (min-width: 1024px) {
		.panel {
			grid-template-columns: minmax(0, 7fr) minmax(0, 5fr);
			align-items: center;
			gap: clamp(var(--s-8), 4vw, var(--s-16));
		}
		.media {
			aspect-ratio: 16 / 11;
			max-height: 68svh;
		}
		.jphone {
			top: 26%;
			width: clamp(140px, 24%, 230px);
		}
		.pager {
			justify-content: flex-end;
		}
		.count {
			margin-right: var(--s-2);
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.ready .names,
		.name,
		.name::after,
		.step {
			transition: none;
		}
	}
</style>
