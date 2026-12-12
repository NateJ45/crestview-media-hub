<script lang="ts">
	// Learn as a lesson index (PUBLIC-LIFT-PLAN step 8). Every free lesson on one numbered list,
	// grouped by job: a big number, the title in large type, one line on what you get, the length
	// on the right, each row a ruled link. From 1024px a sticky picture on the right follows the
	// row you point at or tab to (the first row until then, and without script); on a phone each
	// row carries its own small picture. Videos lead inside a job (the start-here video first,
	// then the other videos, then courses and pages). The list is training links, read with
	// linksOf(page.data), never the code list. Patterns (searched 2026-12-12): Obys's numbered
	// rows on rules, Ponder and EverWonder's list with one row lit, Warm & Fuzzy's preview beside
	// the list, Electra Filmworks's ruled rows. DESIGN.md "Learn lesson index".
	import { page } from '$app/state';
	import type { GuidesBlock } from '#lib/blocks/types.js';
	import Icon from '#lib/components/Icon.svelte';
	import SectionHeader from '#lib/components/ui/SectionHeader.svelte';
	import { jobsByTeam } from '#lib/content/hub.js';
	import { guideLength, guideNote, guideThumb, guidesFor, type Guide } from '#lib/content/learn.js';
	import { linksOf } from '#lib/training-links-page.js';

	let { block }: { block: GuidesBlock } = $props();
	const headId = $derived(`${block.id}-h`);

	type Row = { n: number; guide: Guide; job: string; thumb: string | null };
	type Group = { key: string; name: string; rows: Row[] };

	/** Videos first (the start-here one leads), then courses and pages. */
	const videosFirst = (list: Guide[]) =>
		[...list].sort((a, b) => Number(b.kind === 'Video') - Number(a.kind === 'Video'));

	const groups = $derived.by(() => {
		const all = linksOf(page.data).guides;
		const out: Group[] = [];
		let n = 0;
		const add = (key: string, name: string, list: Guide[]) => {
			if (!list.length) return;
			out.push({
				key,
				name,
				rows: videosFirst(list).map((guide) => ({
					n: ++n,
					guide,
					job: key,
					thumb: guideThumb(guide.href)
				}))
			});
		};
		for (const j of jobsByTeam('av')) add(j.key, j.name, guidesFor(j.key, all));
		add('general', 'How the room fits together', guidesFor('general', all));
		return out;
	});
	const flat = $derived(groups.flatMap((g) => g.rows));
	const total = $derived(flat.length);

	let active = $state(1);
	const current = $derived(flat.find((r) => r.n === active) ?? flat[0]);
	const pad = (n: number) => String(n).padStart(2, '0');
	const dot = (job: string) => (job === 'general' ? 'var(--pub-quiet)' : `var(--${job})`);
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
		<div class="lists">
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
									style:--dot={dot(r.job)}
									onpointerenter={() => (active = r.n)}
									onfocus={() => (active = r.n)}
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
											{r.guide.source} · {guideNote(r.guide)}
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
													height="100"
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
			<!-- The picture only repeats what the row says, so it is hidden from screen readers. -->
			<aside class="preview" aria-hidden="true">
				<span class="frame" style:--dot={dot(current.job)}>
					{#if current.thumb}
						{#key current.n}
							<img src={current.thumb} alt="" width="480" height="300" decoding="async" />
						{/key}
						<span class="play"><Icon name="play" size={26} /></span>
					{:else}
						<span class="blank"><Icon name="external" size={40} /></span>
					{/if}
				</span>
				<span class="pcap">
					<span class="pnum">{pad(current.n)} / {pad(total)}</span>
					<span class="pname">{current.guide.title}</span>
				</span>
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
		transition: padding-left var(--dur-3) var(--ease-out);
	}
	.row::before {
		content: '';
		position: absolute;
		inset-block: var(--s-3);
		left: 0;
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
		aspect-ratio: 16 / 10;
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
		.row.on {
			padding-left: var(--s-4);
		}
		.preview {
			display: grid;
			gap: var(--s-3);
			position: sticky;
			top: calc(var(--topline-h) + var(--s-6));
		}
		.frame {
			position: relative;
			display: block;
			aspect-ratio: 16 / 10;
			overflow: hidden;
			border-radius: var(--r-xl);
			background: var(--pub-stage);
			box-shadow: var(--e-2);
		}
		.frame img {
			display: block;
			width: 100%;
			height: 100%;
			object-fit: cover;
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
			color: var(--pub-on-stage);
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
	}
	@media (prefers-reduced-motion: reduce) {
		.row,
		.row::before {
			transition: none;
		}
		.frame img {
			animation: none;
		}
	}
</style>
