<script lang="ts">
	// The AV page's control room (public lift step 9, 2026-12-12). Two parts that share one
	// selection: the signal path (how a Sunday flows through the team, drawn as hairline lanes
	// with the jobs as stations in their colours) and the deck (the four jobs in a framed panel,
	// one in focus at a time). Pressing a station brings that job into focus and scrolls the deck
	// into view. Patterns from Details: a framed deck with one card in focus (Studio Alphonse), a
	// segmented progress row and a numbered label (TTM), a list of tabs beside a readout panel
	// (Antimetal), guide lines over footage (First Frame). No pin, no snap, no auto-advance: the
	// tabs take Arrow keys, Home and End. Without a script every station is a link to its job and
	// every job is drawn, one after another, with its counts. DESIGN.md "Control room".
	import { onMount, tick } from 'svelte';
	import { page } from '$app/state';
	import { countsFor, lanesOf } from '#lib/blocks/control-room.js';
	import { wrapIndex } from '#lib/blocks/job-carousel.js';
	import { jobFromHash } from '#lib/blocks/job-story.js';
	import { resolvePhoto } from '#lib/blocks/photos.js';
	import type { ControlRoomBlock, LiveData } from '#lib/blocks/types.js';
	import { pickVideo } from '#lib/blocks/videos.js';
	import Icon from '#lib/components/Icon.svelte';
	import PhotoPlaceholder from '#lib/components/PhotoPlaceholder.svelte';
	import Button from '#lib/components/ui/Button.svelte';
	import { tryHref } from '#lib/content/involved.js';
	import { jobIcon } from '#lib/content/jobs.js';
	import InlineText from './InlineText.svelte';
	import JobEdit from './parts/JobEdit.svelte';

	let { block, bench = [] }: { block: ControlRoomBlock; bench?: NonNullable<LiveData['bench']> } =
		$props();
	const headId = $derived(`${block.id}-h`);
	const lanes = $derived(lanesOf(block.stages));
	const keys = $derived(block.jobs.map((j) => j.key as string));
	const total = $derived(block.jobs.length);
	const wanted = $derived(block.wantedText ?? 'Help wanted');
	const video = (ref: string | undefined) => pickVideo(ref, page.data.libraryVideos);
	const num = (i: number) => String(i + 1).padStart(2, '0');

	let current = $state(0);
	let ready = $state(false);
	let inView = $state(false);
	let held = $state(false);
	let choice = $state<Record<string, boolean>>({});
	let root = $state<HTMLElement>();
	let deck = $state<HTMLElement>();
	const tabs = $state<HTMLButtonElement[]>([]);
	const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
	const isPaused = (key: string) => choice[key] ?? held;
	const stationOn = (job: string | undefined) => !!job && keys[current] === job;

	function go(i: number, focus = false) {
		const n = wrapIndex(i, total);
		current = n;
		if (focus) tabs[n]?.focus({ preventScroll: true });
	}

	function onTabKey(e: KeyboardEvent) {
		const k = e.key;
		const to =
			k === 'ArrowRight' || k === 'ArrowDown'
				? current + 1
				: k === 'ArrowLeft' || k === 'ArrowUp'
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

	// A station is a link to its job (so it works with no script); with a script it also moves the
	// deck and brings it into view.
	function onStation(e: MouseEvent, job: string | undefined) {
		const i = keys.indexOf(job ?? '');
		if (i < 0 || !ready || e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
		e.preventDefault();
		go(i);
		history.replaceState(null, '', `#job-${job}`);
		tick().then(() => {
			deck?.scrollIntoView({ block: 'start', behavior: calm() ? 'auto' : 'smooth' });
			tabs[i]?.focus({ preventScroll: true });
		});
	}

	function syncClips() {
		if (!root) return;
		root.querySelectorAll<HTMLVideoElement>('video[data-clip]').forEach((v) => {
			const key = v.dataset.clip ?? '';
			if (keys[current] === key && inView && !isPaused(key)) v.play().catch(() => {});
			else v.pause();
		});
	}
	function toggle(key: string) {
		choice[key] = !isPaused(key);
		syncClips();
	}

	// The new job's panel arrives with a short fade; reduced motion gets none.
	let shown = -1;
	$effect(() => {
		const i = current;
		void ready;
		syncClips();
		if (!ready) return;
		if (shown === -1 || shown === i) {
			shown = i;
			return;
		}
		shown = i;
		if (calm() || !root) return;
		tick().then(() => {
			root?.querySelector<HTMLElement>(`[data-panel="${i}"] .swap`)?.animate(
				[
					{ opacity: 0, transform: 'translateY(8px)' },
					{ opacity: 1, transform: 'none' }
				],
				{ duration: 260, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }
			);
		});
	});

	onMount(() => {
		const nav = navigator as Navigator & { connection?: { saveData?: boolean } };
		held = calm() || !!nav.connection?.saveData;
		const fromHash = () => {
			const i = jobFromHash(location.hash, keys);
			if (i < 0) return;
			current = i;
			tick().then(() => deck?.scrollIntoView({ block: 'start' }));
		};
		fromHash();
		ready = true;
		const io = new IntersectionObserver(
			([e]) => {
				inView = e.isIntersecting;
				syncClips();
			},
			{ threshold: 0.4 }
		);
		if (deck) io.observe(deck);
		addEventListener('hashchange', fromHash);
		return () => {
			io.disconnect();
			removeEventListener('hashchange', fromHash);
		};
	});
</script>

<section class="cr" id={block.id} aria-labelledby={headId} bind:this={root}>
	<div class="top">
		{#if block.eyebrow}<p class="eyebrow">{block.eyebrow}</p>{/if}
		<h2 class="pub-display-2" id={headId}>{block.title}</h2>
		{#if block.lede}<p class="lede"><InlineText text={block.lede} /></p>{/if}
	</div>

	<!-- The signal path: in on the left, out on the right, each lane a hairline with its stations. -->
	<div class="frame path" role="group" aria-label="How a Sunday flows through the team">
		<i class="cm tl" aria-hidden="true"></i><i class="cm tr" aria-hidden="true"></i>
		<i class="cm bl" aria-hidden="true"></i><i class="cm br" aria-hidden="true"></i>
		{#each lanes as lane, li (li)}
			<div class="lane">
				{#if lane.name}<p class="lane-name">{lane.name}</p>{/if}
				<ol class="nodes">
					{#each lane.nodes as n, i (i)}
						{@const job = n.stage.job || undefined}
						{@const first = i === 0}
						{@const last = i === lane.nodes.length - 1}
						<li class="node-cell" style:--col={n.col}>
							{#if job}
								<a
									class="node station"
									class:on={stationOn(job)}
									href="#job-{job}"
									style:--c="var(--{job})"
									aria-current={stationOn(job) ? 'true' : undefined}
									onclick={(e) => onStation(e, job)}
								>
									<span class="tag"><span class="dot" aria-hidden="true"></span>Job</span>
									<span class="label">{n.stage.label}</span>
									<span class="read">{n.stage.text}</span>
									<span class="go" aria-hidden="true"><Icon name="arrow-right" size={16} /></span>
								</a>
							{:else}
								<div class="node">
									<span class="tag">{first ? 'In' : last ? 'Out' : 'Via'}</span>
									<span class="label">{n.stage.label}</span>
									<span class="read">{n.stage.text}</span>
								</div>
							{/if}
						</li>
					{/each}
				</ol>
			</div>
		{/each}
	</div>

	<!-- The deck: the jobs, one in focus. -->
	<div class="frame deck" id="bench" bind:this={deck}>
		<i class="cm tl" aria-hidden="true"></i><i class="cm tr" aria-hidden="true"></i>
		<i class="cm bl" aria-hidden="true"></i><i class="cm br" aria-hidden="true"></i>

		<div class="rail">
			<p class="count" aria-live="polite">
				<span class="mono">Job {current + 1} of {total}</span>
			</p>
			<div class="segs" aria-hidden="true">
				{#each block.jobs as job, i (job.key)}
					<span
						class="seg"
						class:on={i <= current}
						class:cur={i === current}
						style:--c="var(--{job.key})"
					></span>
				{/each}
			</div>
			<div class="tabs" role="tablist" aria-label="The jobs" aria-orientation="vertical">
				{#each block.jobs as job, i (job.key)}
					{@const n = countsFor(bench, job.key)}
					<button
						type="button"
						role="tab"
						class="tab"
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
						<span class="mono num">{num(i)}</span>
						<span class="tname">{job.name}</span>
						{#if n}
							<span class="mono tcount">{n.trained} trained</span>
						{/if}
					</button>
				{/each}
			</div>
		</div>

		<div class="panels">
			{#each block.jobs as job, i (job.key)}
				{@const clip = video(job.clip)}
				{@const photo = resolvePhoto(job.photo, page.data.libraryPhotos)}
				{@const n = countsFor(bench, job.key)}
				<div
					class="panel"
					class:cur={i === current}
					role="tabpanel"
					id="job-{job.key}"
					data-panel={i}
					aria-labelledby="{block.id}-tab-{job.key}"
					style:--c="var(--{job.key})"
				>
					<div class="swap">
						<div class="media">
							<PhotoPlaceholder
								tone={job.key}
								icon={jobIcon[job.key]}
								{photo}
								{clip}
								clipKey={job.key}
								sizes="(min-width: 1024px) 44vw, 92vw"
							/>
							<i class="gm tl" aria-hidden="true"></i><i class="gm tr" aria-hidden="true"></i>
							<i class="gm bl" aria-hidden="true"></i><i class="gm br" aria-hidden="true"></i>
							{#if clip && photo}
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
								<span class="dot" aria-hidden="true">
									<Icon name={jobIcon[job.key]} size={20} />
								</span>
								<span>{job.name}</span>
							</h3>
							{#if n}
								<p class="readout">
									<span class="chip"><b>{n.trained}</b> trained</span>
									<span class="chip"><b>{n.learning}</b> learning</span>
									{#if n.wanted}<span class="chip want">{wanted}</span>{/if}
								</p>
							{/if}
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
										<dt>What you learn</dt>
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
								<Button href="{tryHref}?team=av&job={job.key}" iconEnd="arrow-right">
									Try this job
								</Button>
								<JobEdit jobKey={job.key} />
							</div>
						</div>
					</div>
				</div>
			{/each}
		</div>
	</div>
</section>

<style>
	.cr {
		position: relative;
		isolation: isolate;
		padding-block: var(--pub-section);
		scroll-margin-top: var(--pub-anchor);
		display: grid;
		gap: var(--pub-stack-2);
		color: var(--pub-ink);
		min-width: 0;
	}
	.cr::before {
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
		margin: 0;
		overflow-wrap: break-word;
	}
	.eyebrow,
	.mono,
	.tag,
	.lane-name,
	.chip {
		font-family: var(--mono);
		font-size: var(--t-xs);
		line-height: var(--lh-head);
	}
	.eyebrow {
		margin: 0;
		color: var(--pub-quiet);
	}
	.lede {
		margin: 0;
		font-size: var(--pub-lede);
		line-height: var(--lh-body);
		color: var(--ink2);
	}

	/* ---------- A frame with corner marks ---------- */
	.frame {
		position: relative;
		min-width: 0;
		padding: var(--pub-card-pad);
		border-radius: var(--r-lg);
		background: var(--pub-paper);
		box-shadow: var(--ring);
	}
	.cm,
	.gm {
		position: absolute;
		display: block;
		width: var(--s-3);
		height: var(--s-3);
		border: 0 solid var(--pub-quiet);
		pointer-events: none;
	}
	.cm.tl,
	.gm.tl {
		top: var(--s-2);
		left: var(--s-2);
		border-top-width: var(--ring-w-1);
		border-left-width: var(--ring-w-1);
	}
	.cm.tr,
	.gm.tr {
		top: var(--s-2);
		right: var(--s-2);
		border-top-width: var(--ring-w-1);
		border-right-width: var(--ring-w-1);
	}
	.cm.bl,
	.gm.bl {
		bottom: var(--s-2);
		left: var(--s-2);
		border-bottom-width: var(--ring-w-1);
		border-left-width: var(--ring-w-1);
	}
	.cm.br,
	.gm.br {
		bottom: var(--s-2);
		right: var(--s-2);
		border-bottom-width: var(--ring-w-1);
		border-right-width: var(--ring-w-1);
	}
	/* Guide marks over the picture: thin corner brackets, drawn light with a dark edge so they read
	   on any picture; the picture itself is never covered. */
	.gm {
		border-color: var(--white);
		filter: drop-shadow(0 0 1px var(--black));
	}

	/* ---------- The signal path ---------- */
	.path {
		display: grid;
		gap: var(--pub-stack-1);
	}
	.lane {
		display: grid;
		gap: var(--s-2);
		min-width: 0;
	}
	.lane-name {
		margin: 0;
		color: var(--pub-quiet);
	}
	.nodes {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: var(--s-3);
		position: relative;
	}
	/* Phone: a vertical hairline runs down the left of the lane, the nodes hang off it. */
	.nodes::before {
		content: '';
		position: absolute;
		top: 0;
		bottom: 0;
		left: var(--s-2);
		border-left: var(--ring-w-1) solid var(--pub-rule);
	}
	.node-cell {
		min-width: 0;
		padding-left: var(--s-6);
		position: relative;
	}
	.node-cell::before {
		content: '';
		position: absolute;
		top: var(--s-5);
		left: var(--s-2);
		width: var(--s-4);
		border-top: var(--ring-w-1) solid var(--pub-rule);
	}
	.node {
		display: grid;
		gap: var(--s-h);
		align-content: start;
		min-height: 44px;
		height: 100%;
		padding: var(--s-3) var(--s-4);
		border-radius: var(--r-sm);
		background: var(--pub-paper);
		box-shadow: var(--ring);
		color: var(--pub-ink);
		text-decoration: none;
		min-width: 0;
	}
	.node .tag {
		display: inline-flex;
		align-items: center;
		gap: var(--s-2);
		color: var(--pub-quiet);
	}
	.node .label {
		font-weight: var(--w-semi);
		font-size: var(--t-base);
		line-height: var(--lh-head);
		overflow-wrap: break-word;
	}
	.node .read {
		font-size: var(--t-sm);
		line-height: var(--lh-body);
		color: var(--ink2);
	}
	.station {
		position: relative;
		transition:
			transform var(--dur-1) var(--ease-out),
			background-color var(--dur-2) var(--ease-out);
	}
	/* The job's colour as a bar down the left edge. */
	.station::before {
		content: '';
		position: absolute;
		inset: 0 auto 0 0;
		width: var(--s-1);
		border-radius: var(--r-sm) 0 0 var(--r-sm);
		background: var(--c);
	}
	.station .dot {
		width: var(--s-2);
		height: var(--s-2);
		border-radius: 50%;
		background: var(--c);
	}
	.station .go {
		position: absolute;
		top: var(--s-3);
		right: var(--s-3);
		color: var(--c);
	}
	.station.on {
		background: color-mix(in srgb, var(--c) 10%, var(--pub-paper));
		box-shadow: inset 0 0 0 var(--ring-w-2) var(--c);
	}
	@media (hover: hover) {
		.station:hover {
			background: color-mix(in srgb, var(--c) 8%, var(--pub-paper));
		}
	}
	.station:active {
		transform: scale(0.99);
	}
	.station:focus-visible,
	.tab:focus-visible,
	.pp:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 3px;
	}

	/* ---------- The deck ---------- */
	.deck {
		display: grid;
		gap: var(--pub-stack-1);
		scroll-margin-top: var(--pub-anchor);
	}
	.rail {
		display: grid;
		gap: var(--s-3);
		align-content: start;
		min-width: 0;
	}
	.count {
		margin: 0;
		color: var(--pub-quiet);
	}
	/* Progress segments: one per job, filled up to the one in focus. */
	.segs {
		display: grid;
		grid-auto-flow: column;
		grid-auto-columns: 1fr;
		gap: var(--s-1);
	}
	.seg {
		height: var(--s-1);
		border-radius: var(--r-hair);
		background: var(--pub-rule);
		transition: background-color var(--dur-3) var(--ease-out);
	}
	.seg.on {
		background: var(--c);
	}
	.tabs {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: var(--s-2);
	}
	.tab {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		grid-template-areas:
			'num name'
			'num count';
		align-items: center;
		column-gap: var(--s-3);
		min-height: 52px;
		padding: var(--s-2) var(--s-3);
		border: 0;
		border-radius: var(--r-sm);
		background: transparent;
		box-shadow: var(--ring);
		color: var(--pub-quiet);
		font-family: var(--sans);
		text-align: left;
		cursor: pointer;
		transition:
			background-color var(--dur-2) var(--ease-out),
			color var(--dur-2) var(--ease-out);
	}
	.tab .num {
		grid-area: num;
		color: var(--c);
	}
	.tab .tname {
		grid-area: name;
		font-size: var(--t-base);
		font-weight: var(--w-semi);
		overflow-wrap: anywhere;
	}
	.tab .tcount {
		grid-area: count;
		color: var(--pub-quiet);
	}
	.tab.on {
		color: var(--pub-ink);
		background: var(--pub-tint);
		box-shadow: inset 0 0 0 var(--ring-w-2) var(--c);
	}
	@media (hover: hover) {
		.tab:not(.on):hover {
			color: var(--pub-ink);
		}
	}
	:global(html:not(.js)) .rail {
		display: none;
	}

	.panels {
		min-width: 0;
	}
	/* With scripts, one job at a time; without, every job one after another. */
	:global(html.js) .panel:not(.cur) {
		display: none;
	}
	.panel {
		min-width: 0;
		scroll-margin-top: var(--pub-anchor);
	}
	.panel + .panel {
		margin-top: var(--pub-stack-2);
	}
	:global(html.js) .panel + .panel {
		margin-top: 0;
	}
	.swap {
		display: grid;
		gap: var(--pub-stack-1);
		min-width: 0;
	}
	.media {
		position: relative;
		aspect-ratio: 4 / 3;
		overflow: hidden;
		border-radius: var(--r-lg);
		background: var(--sf2);
		--osd-br: none;
	}
	.media :global(.photo),
	.media :global(.ph),
	.media :global(img),
	.media :global(video) {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		border-radius: 0;
		object-fit: cover;
	}
	.pp {
		position: absolute;
		z-index: 2;
		bottom: var(--s-3);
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
		gap: var(--s-3);
		margin: 0;
		font-size: var(--t-xl, 1.5rem);
		font-weight: var(--w-semi);
		line-height: var(--lh-head);
		letter-spacing: var(--track-head);
	}
	.head .dot {
		display: grid;
		place-items: center;
		width: 36px;
		height: 36px;
		border-radius: 50%;
		color: var(--white);
		background: var(--c);
	}
	.readout {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
		margin: 0;
	}
	.chip {
		padding: var(--s-1) var(--s-3);
		border-radius: var(--r-xs);
		background: var(--sf2);
		color: var(--ink2);
	}
	.chip b {
		font-weight: var(--w-semi);
		color: var(--pub-ink);
	}
	.chip.want {
		background: color-mix(in srgb, var(--c) 14%, var(--pub-paper));
		color: var(--pub-ink);
		box-shadow: inset 0 0 0 var(--ring-w-1) var(--c);
	}
	.facts {
		margin: 0;
		display: grid;
	}
	.facts > div {
		display: grid;
		gap: var(--s-h);
		padding-block: var(--s-3);
		border-top: var(--ring-w-1) solid var(--pub-rule);
	}
	dt {
		font-family: var(--mono);
		font-size: var(--t-xs);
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
	@media (max-width: 719.98px) {
		.act :global(.btn) {
			width: 100%;
			min-height: var(--btn-h-lg);
		}
	}

	/* Phone: a node is a tag column and a words column, so ten of them stay short. */
	@media (max-width: 719.98px) {
		.node {
			grid-template-columns: 3.25rem minmax(0, 1fr);
			column-gap: var(--s-2);
			row-gap: var(--s-h);
			padding: var(--s-2) var(--s-3);
		}
		.node .tag {
			grid-row: 1;
			grid-column: 1;
		}
		.node .label {
			grid-row: 1;
			grid-column: 2;
			padding-right: var(--s-5);
		}
		.node .read {
			grid-row: 2;
			grid-column: 2;
		}
		.station .go {
			top: var(--s-2);
		}
		.node-cell::before {
			top: var(--s-4);
		}
	}

	/* ---------- From 720px: the path runs left to right, the deck gets a rail ---------- */
	@media (min-width: 720px) {
		.nodes {
			grid-template-columns: repeat(4, minmax(0, 1fr));
			gap: var(--pub-grid-gap);
			align-items: stretch;
		}
		/* The hairline runs through the lane behind the nodes, so a gap reads as signal passing. */
		.nodes::before {
			top: var(--s-5);
			bottom: auto;
			left: 0;
			right: 0;
			border-left: 0;
			border-top: var(--ring-w-1) solid var(--pub-rule);
		}
		.node-cell {
			grid-column: var(--col);
			padding-left: 0;
		}
		.node-cell::before {
			display: none;
		}
		.lane {
			grid-template-columns: 7.5rem minmax(0, 1fr);
			align-items: start;
			column-gap: var(--pub-grid-gap);
		}
		.lane-name {
			padding-top: var(--s-3);
		}
		.tabs {
			grid-template-columns: minmax(0, 1fr);
		}
	}
	@media (min-width: 1024px) {
		.deck {
			grid-template-columns: minmax(0, 4fr) minmax(0, 8fr);
			column-gap: var(--pub-stack-2);
		}
		.swap {
			grid-template-columns: minmax(0, 6fr) minmax(0, 5fr);
			align-items: start;
			gap: var(--pub-stack-2);
		}
		.media {
			aspect-ratio: 4 / 5;
			max-height: 68svh;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.station,
		.tab,
		.seg {
			transition: none;
		}
	}
</style>
