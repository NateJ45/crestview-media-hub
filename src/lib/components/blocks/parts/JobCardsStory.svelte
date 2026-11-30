<script lang="ts">
	// The jobs as a story (public redesign): one chapter per job, each with its clip or
	// picture, why it matters, how long it takes to learn and what a Sunday asks. From 1024px
	// the names sit in a sticky list on the left and the chapters stack on the right; below
	// that the chapters are a swipe row with Previous and Next. It is one list in the markup,
	// readable with no script (just six stacked chapters). Nothing is pinned or snapped on the
	// page axis. Clips play only while on screen, never under reduced motion or Save-Data.
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import { resolvePhoto } from '#lib/blocks/photos.js';
	import type { JobCardsBlock } from '#lib/blocks/types.js';
	import { pickVideo } from '#lib/blocks/videos.js';
	import Icon from '#lib/components/Icon.svelte';
	import PhotoPlaceholder from '#lib/components/PhotoPlaceholder.svelte';
	import { Button } from '#lib/components/ui/index.js';
	import { jobs as allJobs } from '#lib/content/hub.js';
	import { tryHref } from '#lib/content/involved.js';
	import { jobIcon } from '#lib/content/jobs.js';

	let { block }: { block: JobCardsBlock } = $props();
	const headId = $derived(`${block.id}-h`);
	const teamOf = (key: string) => allJobs.find((j) => j.key === key)?.team;

	let current = $state(0);
	let phone = $state(false);
	// The visitor's choice per clip; until they choose, reduced motion or Save-Data holds all.
	let choice = $state<Record<string, boolean>>({});
	let held = $state(false);
	const visible = new Set<string>();
	let row = $state<HTMLElement>();
	const total = $derived(block.jobs.length);

	const video = (ref: string | undefined) => pickVideo(ref, page.data.libraryVideos);
	const isPaused = (key: string) => choice[key] ?? held;

	function syncClip(key: string) {
		const v = document.querySelector<HTMLVideoElement>(`#${block.id} video[data-clip="${key}"]`);
		if (!v) return;
		if (isPaused(key) || !visible.has(key)) v.pause();
		else v.play().catch(() => {});
	}
	function toggle(key: string) {
		choice[key] = !isPaused(key);
		syncClip(key);
	}

	function go(i: number) {
		const n = Math.min(total - 1, Math.max(0, i));
		const li = row?.children[n] as HTMLElement | undefined;
		const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
		li?.scrollIntoView({
			behavior: reduce ? 'auto' : 'smooth',
			inline: 'start',
			block: 'nearest'
		});
		current = n;
	}
	function onKey(e: KeyboardEvent) {
		if (!phone) return;
		if (e.key === 'ArrowRight') {
			e.preventDefault();
			go(current + 1);
		} else if (e.key === 'ArrowLeft') {
			e.preventDefault();
			go(current - 1);
		}
	}

	onMount(() => {
		const nav = navigator as Navigator & { connection?: { saveData?: boolean } };
		held = matchMedia('(prefers-reduced-motion: reduce)').matches || !!nav.connection?.saveData;

		const mq = matchMedia('(max-width: 1023.98px)');
		phone = mq.matches;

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

		// Which chapter is in view: the one crossing the middle (desktop) or the card in the row.
		let io: IntersectionObserver | undefined;
		function watch() {
			phone = mq.matches;
			io?.disconnect();
			io = new IntersectionObserver(
				(entries) => {
					for (const e of entries) {
						if (e.isIntersecting) current = Number((e.target as HTMLElement).dataset.i);
					}
				},
				phone ? { root: row, threshold: 0.6 } : { rootMargin: '-45% 0px -45% 0px', threshold: 0 }
			);
			document
				.querySelectorAll<HTMLElement>(`#${block.id} [data-chapter]`)
				.forEach((el) => io!.observe(el));
		}
		watch();
		mq.addEventListener('change', watch);

		return () => {
			mq.removeEventListener('change', watch);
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

	<div class="cols">
		<nav class="names" aria-label="The jobs">
			<ol>
				{#each block.jobs as job, i (job.key)}
					<li>
						<a
							href="#job-{job.key}"
							class:on={i === current}
							aria-current={i === current ? 'true' : undefined}
						>
							{job.name}
						</a>
					</li>
				{/each}
			</ol>
		</nav>

		<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
		<ul
			class="chapters"
			bind:this={row}
			aria-label="The jobs, one after another"
			tabindex={phone ? 0 : undefined}
			onkeydown={onKey}
		>
			{#each block.jobs as job, i (job.key)}
				{@const clip = video(job.clip)}
				<li
					class="chapter"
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
							sizes="(min-width: 1024px) 60vw, 80vw"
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

					<h3 class="head pub-display-2">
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
						{#if teamOf(job.key) === 'creative'}
							<a class="meet" href="/creative">Meet the Creative team</a>
						{/if}
					</div>
				</li>
			{/each}
		</ul>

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
</section>

<style>
	.story {
		position: relative;
		isolation: isolate;
		padding-block: var(--pub-section);
		scroll-margin-top: var(--sticky-top);
		display: grid;
		gap: var(--s-8);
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
		gap: var(--s-3);
		max-width: 48rem;
		min-width: 0;
	}
	.top h2 {
		overflow-wrap: break-word;
	}
	.lede {
		margin: 0;
		font-size: var(--pub-lede);
		line-height: 1.4;
		color: var(--ink2);
	}
	.more,
	.meet {
		justify-self: start;
		font-weight: 700;
		color: var(--pub-ink);
		text-underline-offset: 0.2em;
	}
	.more:focus-visible,
	.meet:focus-visible,
	.names a:focus-visible,
	.pp:focus-visible,
	.step:focus-visible,
	.chapters:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 3px;
	}

	.cols {
		display: grid;
		gap: var(--s-4);
		min-width: 0;
	}
	.names {
		display: none;
	}

	/* ---------- Phone: a swipe row ---------- */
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
		width: min(80vw, 340px);
		scroll-snap-align: start;
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		align-content: start;
		gap: var(--s-3);
		scroll-margin-top: var(--sticky-top);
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
		background: linear-gradient(to top, rgb(0 0 0 / 0.72), transparent);
		pointer-events: none;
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
		font-size: var(--t-xl, 1.5rem);
		color: #fff;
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
		color: #fff;
		background: rgb(0 0 0 / 0.6);
		cursor: pointer;
	}
	.facts {
		margin: 0;
		display: grid;
		gap: 0;
	}
	.facts > div {
		display: grid;
		gap: var(--s-1);
		padding-block: var(--s-3);
		border-top: 1px solid var(--pub-rule);
	}
	dt {
		font-size: var(--t-xs);
		font-weight: 700;
		letter-spacing: 0.06em;
		text-transform: uppercase;
		color: var(--pub-quiet);
	}
	dd {
		margin: 0;
		font-size: var(--t-base);
		line-height: 1.5;
		overflow-wrap: break-word;
	}
	.act {
		display: grid;
		justify-items: start;
		gap: var(--s-3);
	}
	.pager {
		display: flex;
		align-items: center;
		gap: var(--s-2);
	}
	.count {
		margin-right: auto;
		font-weight: 700;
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
		box-shadow: 0 0 0 1px var(--pub-rule);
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

	/* ---------- Desktop: sticky names, stacked chapters ---------- */
	@media (min-width: 1024px) {
		.cols {
			grid-template-columns: minmax(0, 4fr) minmax(0, 8fr);
			gap: var(--s-8);
			align-items: start;
		}
		.names {
			display: block;
			position: sticky;
			top: var(--sticky-top);
			padding-top: var(--s-4);
		}
		.names ol {
			list-style: none;
			margin: 0;
			padding: 0;
			display: grid;
			gap: var(--s-2);
		}
		.names a {
			display: block;
			padding-block: var(--s-1);
			font-size: var(--t-lg);
			font-weight: 700;
			line-height: 1.15;
			text-decoration: none;
			color: var(--pub-quiet);
			transition:
				color var(--dur-2) var(--ease-out),
				font-size var(--dur-2) var(--ease-out);
		}
		.names a.on {
			font-size: var(--pub-display-2);
			letter-spacing: -0.025em;
			color: var(--pub-ink);
		}
		.chapters {
			grid-column: 2;
			grid-row: 1;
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
			gap: var(--s-4);
		}
		.head {
			grid-area: auto;
			order: 1;
			color: var(--pub-ink);
			padding: 0;
			font-size: var(--t-base);
			pointer-events: auto;
		}
		/* The sticky list beside it already says the job name large: the heading stays for
		   structure, and only the colour bar and icon show, as a small label. */
		.head .nm {
			position: absolute;
			width: 1px;
			height: 1px;
			margin: -1px;
			padding: 0;
			overflow: hidden;
			clip-path: inset(50%);
			white-space: nowrap;
		}
		.bar {
			position: static;
			flex: none;
			width: 2.5rem;
			height: 6px;
			border-radius: 4px;
		}
		.media {
			grid-area: auto;
			order: 2;
			aspect-ratio: 16 / 9;
			max-height: 56vh;
			width: 100%;
		}
		.media::after {
			display: none;
		}
		.facts {
			order: 3;
			grid-template-columns: repeat(2, minmax(0, 1fr));
			column-gap: var(--s-6);
		}
		.act {
			order: 4;
			grid-auto-flow: column;
			justify-content: start;
			align-items: center;
			gap: var(--s-5);
		}
		.pager {
			display: none;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.names a {
			transition: none;
		}
	}
</style>
