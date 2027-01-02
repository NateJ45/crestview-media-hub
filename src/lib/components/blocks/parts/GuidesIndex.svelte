<script lang="ts">
	// Learn as a lesson index (PUBLIC-LIFT-PLAN step 8). Every free lesson on one numbered list,
	// grouped by job: a big number, the title in large type, one line on what you get, the length
	// on the right, each row a ruled link. From 1024px a sticky picture on the right shows the
	// lesson you are reading: the row level with it as you scroll, or the one you point at or tab
	// to. It is a second way into the same lesson for a mouse (a play button that does nothing is
	// a lie), and hidden from screen readers and the Tab key, which already have the row. Without
	// script it is the first lesson. On a phone each row carries its own small picture. Videos
	// lead inside a job (the start-here video first,
	// then the other videos, then courses and pages). The list is training links, read with
	// linksOf(page.data), never the code list. Patterns (searched 2026-12-12): Obys's numbered
	// rows on rules, Ponder and EverWonder's list with one row lit, Warm & Fuzzy's preview beside
	// the list, Electra Filmworks's ruled rows. DESIGN.md "Learn lesson index".
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import type { GuidesBlock } from '#lib/blocks/types.js';
	import Icon from '#lib/components/Icon.svelte';
	import SectionHeader from '#lib/components/ui/SectionHeader.svelte';
	import Sketch from '#lib/components/ui/Sketch.svelte';
	import { jobsByTeam, type JobKey } from '#lib/content/hub.js';
	import {
		guideLength,
		guideNote,
		guideThumb,
		guidesFor,
		homeJob,
		type Guide,
		type GuideJob
	} from '#lib/content/learn.js';
	import { JOB_SKETCH } from '#lib/sketches.js';
	import { linksOf } from '#lib/training-links-page.js';

	let { block }: { block: GuidesBlock } = $props();
	const headId = $derived(`${block.id}-h`);

	/** `also`: "Camera", for a lesson that serves a second job. It is listed once, and says so. */
	type Row = { n: number; guide: Guide; job: string; thumb: string | null; also: string };
	type Group = { key: string; name: string; rows: Row[] };

	/** Videos first (the start-here one leads), then courses and pages. */
	const videosFirst = (list: Guide[]) =>
		[...list].sort((a, b) => Number(b.kind === 'Video') - Number(a.kind === 'Video'));

	const groups = $derived.by(() => {
		const all = linksOf(page.data).guides;
		const jobs = jobsByTeam('av');
		const keys: GuideJob[] = [...jobs.map((j) => j.key), 'general'];
		const out: Group[] = [];
		let n = 0;
		const add = (key: GuideJob, name: string) => {
			const list = guidesFor(key, all).filter((g) => homeJob(g, keys) === key);
			if (!list.length) return;
			out.push({
				key,
				name,
				rows: videosFirst(list).map((guide) => ({
					n: ++n,
					guide,
					job: key,
					thumb: guideThumb(guide.href),
					also: jobs
						.filter((j) => j.key !== key && guide.jobs.includes(j.key))
						.map((j) => j.name)
						.join(' and ')
				}))
			});
		};
		for (const j of jobs) add(j.key, j.name);
		add('general', 'How the room fits together');
		return out;
	});
	const flat = $derived(groups.flatMap((g) => g.rows));
	const total = $derived(flat.length);

	let active = $state(1);
	/** The picture before this one: it stays underneath while the new one fades in. */
	let under = $state<string | null>(null);
	let lists = $state<HTMLElement>();
	/** The pointer is on the list, so the row under it is the one, not the scroll's. */
	let over = false;
	/** Tabbing to a row can move the page: the scroll leaves that row's picture alone until then. */
	let hold = 0;
	const current = $derived(flat.find((r) => r.n === active) ?? flat[0]);

	function show(n: number) {
		if (n === active) return;
		const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
		under = calm ? null : (current?.thumb ?? null);
		active = n;
	}

	onMount(() => {
		const wide = matchMedia('(min-width: 1024px)');
		let frame = 0;
		// The lesson being read is the last row to have passed a line about level with the middle of
		// the picture. Read from where the rows are, so a jump (a link to a group, the End key) is right.
		function read() {
			frame = 0;
			if (!lists || over || performance.now() < hold || !wide.matches) return;
			const line = innerHeight * 0.33;
			let n = 1;
			for (const row of lists.querySelectorAll<HTMLElement>('[data-n]')) {
				if (row.getBoundingClientRect().top > line) break;
				n = Number(row.dataset.n);
			}
			show(n);
		}
		const queue = () => {
			if (!frame) frame = requestAnimationFrame(read);
		};
		queue();
		addEventListener('scroll', queue, { passive: true });
		return () => {
			removeEventListener('scroll', queue);
			cancelAnimationFrame(frame);
		};
	});

	// Fetch the two neighbours' pictures ahead, so the next one is there when its row comes up.
	$effect(() => {
		if (!matchMedia('(min-width: 1024px)').matches) return;
		for (const n of [active - 1, active + 1]) {
			const src = flat[n - 1]?.thumb;
			if (src) new Image().src = src;
		}
	});
	const pad = (n: number) => String(n).padStart(2, '0');
	const dot = (job: string) => (job === 'general' ? 'var(--pub-quiet)' : `var(--${job})`);
	/** A lesson with no still of its own (a course, help pages) gets its job's drawing on its tint. */
	const sketch = (job: string) => JOB_SKETCH[job as JobKey] ?? 'map';
	const tint = (job: string) => (job === 'general' ? 'var(--pub-tint)' : `var(--${job}bg)`);
</script>

<section class="index" aria-labelledby={headId}>
	<SectionHeader
		display
		id={headId}
		title={block.title}
		lede={block.lede}
		link={block.link ?? undefined}
	/>

	<div class="body">
		<!-- svelte-ignore a11y_no_static_element_interactions (only notes that the pointer is here) -->
		<div
			class="lists"
			bind:this={lists}
			onpointerenter={() => (over = true)}
			onpointerleave={() => (over = false)}
		>
			{#each groups as g (g.key)}
				<section class="group" aria-labelledby="{block.id}-{g.key}" id="learn-{g.key}">
					<h3 id="{block.id}-{g.key}" class="gh" style:--dot={dot(g.key)}>
						<span class="gdot" aria-hidden="true"></span>{g.name}
						<span class="gcount">{g.rows.length} {g.rows.length === 1 ? 'lesson' : 'lessons'}</span>
					</h3>
					<ol class="rows">
						{#each g.rows as r (r.n)}
							{@const len = guideLength(r.guide.minutes)}
							<li>
								<a
									class="row"
									class:on={active === r.n}
									href={r.guide.href}
									target="_blank"
									rel="noopener noreferrer"
									data-n={r.n}
									style:--dot={dot(r.job)}
									onpointerenter={() => show(r.n)}
									onfocus={() => {
										hold = performance.now() + 700;
										show(r.n);
									}}
								>
									<span class="num" aria-hidden="true">{pad(r.n)}</span>
									<span class="words">
										<span class="title">
											{r.guide.title}<span class="visually-hidden">
												(opens {r.guide.source} in a new tab)
											</span>
										</span>
										<span class="blurb">{r.guide.blurb}</span>
										<span class="meta">
											{r.guide.source} · {guideNote(r.guide)}{r.also ? ` · Also for ${r.also}` : ''}
										</span>
									</span>
									<span class="side">
										{#if r.thumb}
											<span class="mini" aria-hidden="true">
												<img
													src={r.thumb}
													alt=""
													loading="lazy"
													decoding="async"
													width="160"
													height="90"
												/>
											</span>
										{/if}
										{#if len}<span class="len">{len}</span>{/if}
										<span class="out" aria-hidden="true"><Icon name="external" size={18} /></span>
									</span>
								</a>
							</li>
						{/each}
					</ol>
				</section>
			{/each}
		</div>

		{#if current}
			<!-- The same lesson as its row, for a mouse: hidden from screen readers and the Tab key. -->
			<aside class="preview" aria-hidden="true">
				<a
					class="plink"
					href={current.guide.href}
					target="_blank"
					rel="noopener noreferrer"
					tabindex="-1"
				>
					<span
						class="frame"
						style:--ground={current.thumb ? 'var(--pub-stage)' : tint(current.job)}
					>
						{#if under}<img src={under} alt="" width="480" height="270" decoding="async" />{/if}
						{#key current.n}
							{#if current.thumb}
								<img
									class="top"
									src={current.thumb}
									alt=""
									width="480"
									height="270"
									decoding="async"
									onanimationend={() => (under = null)}
								/>
							{:else}
								<span class="top blank" onanimationend={() => (under = null)}>
									<Sketch name={sketch(current.job)} size={140} />
								</span>
							{/if}
						{/key}
						{#if current.thumb}<span class="play"><Icon name="play" size={26} /></span>{/if}
					</span>
					<span class="pcap">
						<span class="pnum">{pad(current.n)} / {pad(total)}</span>
						<span class="pname">{current.guide.title}</span>
						<span class="pnote">{current.guide.source} · {guideNote(current.guide)}</span>
					</span>
				</a>
			</aside>
		{/if}
	</div>
</section>

<style>
	.index {
		display: grid;
		gap: var(--pub-stack-2);
		min-width: 0;
	}
	.body {
		display: grid;
		gap: var(--pub-stack-2);
		min-width: 0;
	}
	.lists {
		display: grid;
		gap: var(--pub-stack-2);
		min-width: 0;
	}
	.group {
		display: grid;
		gap: var(--s-3);
		min-width: 0;
		scroll-margin-top: var(--pub-anchor);
	}
	.gh {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		margin: 0;
		font-size: var(--t-lg);
		font-weight: var(--w-semi);
		letter-spacing: var(--track-head);
		color: var(--pub-ink);
	}
	.gdot {
		flex: none;
		width: 12px;
		height: 12px;
		border-radius: var(--r-pill);
		background: var(--dot);
	}
	.gcount {
		margin-left: auto;
		font-size: var(--t-sm);
		font-weight: var(--w-medium);
		color: var(--pub-quiet);
	}
	/* One gap between rows so two links are never closer than 8px (ui:space); the rule sits on each row. */
	.rows {
		display: grid;
		gap: var(--s-2);
		list-style: none;
		margin: 0;
		padding: 0;
		border-bottom: 1px solid var(--pub-rule);
	}
	.rows > li {
		border-top: 1px solid var(--pub-rule);
	}
	.row {
		position: relative;
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		gap: var(--s-2) var(--s-4);
		align-items: start;
		padding: var(--s-5) 0;
		color: var(--pub-ink);
		text-decoration: none;
	}
	/* The lit row's bar stands outside the words, so nothing in the row moves as the light passes. */
	.row::before {
		content: '';
		position: absolute;
		inset-block: var(--s-3);
		left: calc(-1 * var(--s-4));
		width: 4px;
		border-radius: var(--r-pill);
		background: var(--dot);
		opacity: 0;
		transition: opacity var(--dur-2) var(--ease-out);
	}
	.row:focus-visible {
		outline: 3px solid var(--focus, var(--acc));
		outline-offset: 2px;
		border-radius: var(--r-lg);
	}
	.num {
		font-size: var(--t-2xl);
		font-weight: var(--w-semi);
		line-height: var(--lh-tight);
		letter-spacing: var(--track-tight);
		font-variant-numeric: tabular-nums;
		color: var(--pub-quiet);
		min-width: 2ch;
		transition: color var(--dur-2) var(--ease-out);
	}
	.words {
		display: grid;
		gap: var(--s-1);
		min-width: 0;
	}
	.title {
		font-size: var(--t-xl);
		font-weight: var(--w-semi);
		line-height: var(--lh-head);
		letter-spacing: var(--track-tight);
		text-wrap: balance;
	}
	.blurb {
		font-size: var(--t-base);
		line-height: var(--lh-body);
		color: var(--pub-quiet);
		text-wrap: pretty;
		max-width: 38rem;
	}
	.meta {
		font-size: var(--t-sm);
		color: var(--pub-quiet);
	}
	.side {
		grid-column: 2;
		display: flex;
		align-items: center;
		gap: var(--s-3);
	}
	.mini {
		display: block;
		width: 96px;
		aspect-ratio: 16 / 9;
		overflow: hidden;
		border-radius: var(--r-lg);
		background: var(--pub-stage);
	}
	.mini img {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: cover;
	}
	.len {
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		font-variant-numeric: tabular-nums;
		color: var(--pub-ink);
	}
	.out {
		margin-left: auto;
		display: inline-flex;
		color: var(--pub-quiet);
	}

	.preview {
		display: none;
	}
	/* Cropped to the frame at every width, even while the aside is hidden (a picture whose box
	   does not match its file ratio without object-fit costs Lighthouse's image-aspect-ratio). */
	.frame img {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: cover;
	}

	@media (min-width: 640px) {
		.row {
			grid-template-columns: auto minmax(0, 1fr) auto;
			align-items: center;
		}
		.side {
			grid-column: 3;
		}
	}
	@media (min-width: 1024px) {
		.body {
			grid-template-columns: minmax(0, 7fr) minmax(0, 4fr);
			gap: var(--pub-stack-3);
			align-items: start;
		}
		.num {
			font-size: var(--pub-display-2);
			min-width: 2ch;
		}
		.mini {
			display: none;
		}
		.row.on::before {
			opacity: 1;
		}
		.row.on .num {
			color: var(--pub-ink);
		}
		.preview {
			display: block;
			position: sticky;
			top: calc(var(--topline-h) + var(--s-6));
		}
		.plink {
			display: grid;
			gap: var(--s-4);
			color: var(--pub-ink);
			text-decoration: none;
		}
		.frame {
			position: relative;
			display: block;
			/* YouTube's still is 4:3 with the picture letterboxed inside: 16:9 crops its bars exactly. */
			aspect-ratio: 16 / 9;
			overflow: hidden;
			border-radius: var(--r-xl);
			background: var(--ground);
			box-shadow: var(--e-2);
		}
		/* Two pictures deep: the one before stays under the new one while it fades in, never a blink. */
		.frame img {
			position: absolute;
			inset: 0;
		}
		.frame .top {
			animation: idx-in var(--dur-3) var(--ease-out);
		}
		.play {
			position: absolute;
			left: var(--s-4);
			bottom: var(--s-4);
			display: grid;
			place-items: center;
			width: 52px;
			height: 52px;
			border-radius: var(--r-pill);
			background: var(--pub-on-stage);
			color: var(--pub-stage);
		}
		.blank {
			position: absolute;
			inset: 0;
			display: grid;
			place-items: center;
			background: var(--ground);
		}
		.pcap {
			display: grid;
			gap: var(--s-1);
		}
		.pnum {
			font-size: var(--t-sm);
			font-weight: var(--w-semi);
			font-variant-numeric: tabular-nums;
			color: var(--pub-quiet);
		}
		.pname {
			font-size: var(--t-lg);
			font-weight: var(--w-semi);
			line-height: var(--lh-head);
			text-wrap: balance;
		}
		.pnote {
			font-size: var(--t-sm);
			color: var(--pub-quiet);
		}
	}
	@keyframes idx-in {
		from {
			opacity: 0;
		}
	}
	@media (hover: hover) {
		.row:hover .out {
			color: var(--pub-ink);
		}
		.play {
			transition: transform var(--dur-2) var(--ease-out);
		}
		.plink:hover .play {
			transform: scale(1.08);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.row::before,
		.num,
		.play {
			transition: none;
		}
		.plink:hover .play {
			transform: none;
		}
		.frame .top {
			animation: none;
		}
	}
</style>
