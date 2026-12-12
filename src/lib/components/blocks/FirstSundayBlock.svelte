<script lang="ts">
	// Your first Sunday, one section (public lift step 9, 2026-12-12). It merges what were three
	// sections on /av: the first Sunday in three parts (before, on the day, after), "Sundays you
	// could shadow" (the next open dates from the rota, dates and service times only, every tile a
	// /try?sunday= link) and the path that follows (watch, shadow, run it). A run sheet: ruled rows
	// with a large numeral each, the dates as a readout list beside them, the path as a quiet strip
	// under both. The old anchors still land here: `#sunday` is the section, `#shadow` the dates,
	// `#path` the strip, and `#moments` (the gallery this page no longer has) lands at the top.
	// DESIGN.md "Control room".
	import { page } from '$app/state';
	import { fillTokens } from '#lib/blocks/tokens.js';
	import type { FirstSundayBlock, LiveData } from '#lib/blocks/types.js';
	import Icon from '#lib/components/Icon.svelte';
	import { thisSunday as fallbackSunday } from '#lib/content/hub.js';
	import { withAmPm } from '#lib/team.js';
	import InlineText from './InlineText.svelte';

	let {
		block,
		sundays = []
	}: { block: FirstSundayBlock; sundays?: NonNullable<LiveData['sundays']> } = $props();
	const headId = $derived(`${block.id}-h`);
	const shown = $derived(sundays.slice(0, Math.max(2, Math.min(8, block.count ?? 4))));
	const times = (s: (typeof sundays)[number]) =>
		s.services.map((x) => withAmPm(x.time)).join(' and ');
	const num = (i: number) => String(i + 1).padStart(2, '0');

	// {streamTimes} and {rooms} fill from this Sunday's services, as in the old first-Sunday steps. With no
	// room known, a trailing label such as "Room:" is dropped rather than left with nothing after it.
	const thisSunday = $derived(page.data.sunday ?? fallbackSunday);
	const streamTimes = $derived(
		thisSunday.services.map((s) => `${s.name} at ${s.time}`).join(' and ')
	);
	const rooms = $derived.by(() => {
		const list = [
			...new Set(thisSunday.services.map((s) => (s.room ?? '').trim()).filter(Boolean))
		];
		return list.length > 1 ? `${list.slice(0, -1).join(', ')} and ${list.at(-1)}` : (list[0] ?? '');
	});
	const metaOf = (text: string | undefined) =>
		fillTokens(text ?? '', { streamTimes, rooms })
			.replace(/\s*[.,]?\s*[A-Za-z ]+:\s*$/, '')
			.trim();
</script>

<section class="fs" id={block.id} aria-labelledby={headId}>
	<span class="anchor" id="moments" aria-hidden="true"></span>
	<div class="top">
		{#if block.eyebrow}<p class="eyebrow">{block.eyebrow}</p>{/if}
		<h2 class="pub-display-2" id={headId}>{block.title}</h2>
		{#if block.lede}<p class="lede"><InlineText text={block.lede} /></p>{/if}
	</div>

	<div class="sheet">
		<ol class="steps">
			{#each block.steps as step, i (i)}
				<li class="step">
					<span class="n" aria-hidden="true">{num(i)}</span>
					<div class="body">
						<h3>{step.title}</h3>
						<p class="text">{step.text}</p>
						{#if step.points?.length}
							<ul class="points">
								{#each step.points as p, k (k)}<li>{p}</li>{/each}
							</ul>
						{/if}
						{#if metaOf(step.meta)}<p class="meta">{metaOf(step.meta)}</p>{/if}
					</div>
				</li>
			{/each}
		</ol>

		<div class="dates" id="shadow" aria-labelledby="{block.id}-dates">
			<h3 id="{block.id}-dates">{block.datesTitle}</h3>
			{#if shown.length}
				<ul class="list" role="list" aria-label={block.datesTitle}>
					{#each shown as s, i (s.isoDate)}
						<li>
							<!-- Named by its own words, so "Pick this one" works for voice control (WCAG 2.5.3). -->
							<a class="date" href="/try?sunday={s.isoDate}">
								<span class="dm">
									<span class="mono">{s.month}</span>
									<span class="day">{s.day}</span>
								</span>
								<span class="what">
									<span class="dow">
										Sunday{#if i === 0}<span class="visually-hidden">, </span><span class="next">
												Next
											</span>{/if}
									</span>
									<span class="mono">{times(s)}</span>
								</span>
								<span class="pick">
									<span>Pick<span class="long">&nbsp;this one</span></span>
									<Icon name="arrow-right" size={16} />
								</span>
							</a>
						</li>
					{/each}
				</ul>
			{:else}
				<p class="empty">{block.emptyText}</p>
			{/if}
			<a class="any" href={block.button.href}>
				{block.button.label}<Icon name="arrow-right" size={18} />
			</a>
		</div>
	</div>

	{#if block.path.length}
		<div class="path" id="path" aria-labelledby="{block.id}-path">
			<h3 id="{block.id}-path" class="mono">{block.pathTitle}</h3>
			<ol class="stages">
				{#each block.path as p, i (i)}
					<li>
						<span class="mono when">{p.when}</span>
						<span class="pt">{p.title}</span>
						<span class="ptext">{p.text}</span>
					</li>
				{/each}
			</ol>
		</div>
	{/if}
</section>

<style>
	.fs {
		display: grid;
		gap: var(--pub-stack-2);
		scroll-margin-top: var(--pub-anchor);
		min-width: 0;
	}
	.anchor {
		display: block;
		height: 0;
		scroll-margin-top: var(--pub-anchor);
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
	.mono {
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
		max-width: 36em;
		font-size: var(--pub-lede);
		line-height: var(--lh-body);
		color: var(--ink2);
	}
	.lede :global(strong) {
		color: var(--pub-ink);
		font-weight: var(--w-semi);
	}
	.sheet {
		display: grid;
		gap: var(--pub-stack-2);
		min-width: 0;
	}

	/* ---------- The run sheet ---------- */
	.steps {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		min-width: 0;
	}
	.step {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		column-gap: var(--pub-stack-1);
		padding-block: var(--pub-stack-1);
		border-top: var(--ring-w-1) solid var(--pub-rule);
	}
	.n {
		font-family: var(--mono);
		font-size: var(--t-xl);
		line-height: var(--lh-tight);
		color: var(--pub-quiet);
		font-variant-numeric: tabular-nums;
	}
	.body {
		display: grid;
		gap: var(--s-2);
		min-width: 0;
	}
	.body h3 {
		margin: 0;
		font-size: var(--t-xl);
		font-weight: var(--w-semi);
		line-height: var(--lh-head);
		letter-spacing: var(--track-head);
	}
	.text {
		margin: 0;
		font-size: var(--t-base);
		line-height: var(--lh-body);
		color: var(--ink2);
	}
	.points {
		margin: 0;
		padding: 0;
		list-style: none;
		display: grid;
		gap: var(--s-1);
	}
	.points li {
		position: relative;
		padding-left: var(--s-4);
		font-size: var(--t-base);
		line-height: var(--lh-body);
	}
	.points li::before {
		content: '';
		position: absolute;
		left: 0;
		top: 0.65em;
		width: var(--s-2);
		border-top: var(--ring-w-1) solid var(--pub-quiet);
	}
	.meta {
		justify-self: start;
		max-inline-size: 60ch;
		margin: 0;
		padding: var(--s-1) var(--s-3);
		border-radius: var(--r-xs);
		background: var(--sf2);
		font-family: var(--mono);
		font-size: var(--t-xs);
		line-height: var(--lh-head);
		color: var(--ink2);
	}

	/* ---------- The dates ---------- */
	.dates {
		display: grid;
		gap: var(--s-3);
		align-content: start;
		padding: var(--pub-card-pad);
		border-radius: var(--r-lg);
		background: var(--pub-tint);
		scroll-margin-top: var(--pub-anchor);
		min-width: 0;
	}
	.dates h3 {
		margin: 0;
		font-size: var(--t-lg);
		font-weight: var(--w-semi);
		line-height: var(--lh-head);
	}
	.list {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: var(--s-2);
	}
	.date {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr) auto;
		align-items: center;
		column-gap: var(--s-4);
		min-height: 56px;
		padding: var(--s-2) var(--s-4);
		border-radius: var(--r-sm);
		background: var(--pub-paper);
		box-shadow: var(--ring);
		color: var(--pub-ink);
		text-decoration: none;
		transition: background-color var(--dur-2) var(--ease-out);
	}
	.dm {
		display: grid;
		justify-items: center;
		min-width: 3.5rem;
		line-height: var(--lh-tight);
	}
	.dm .mono {
		color: var(--pub-quiet);
	}
	.day {
		font-size: var(--t-xl);
		font-weight: var(--w-semi);
		font-variant-numeric: tabular-nums;
	}
	.what {
		display: grid;
		gap: var(--s-h);
		min-width: 0;
	}
	.dow {
		font-weight: var(--w-semi);
		font-size: var(--t-base);
	}
	.what .mono {
		color: var(--pub-quiet);
	}
	.next {
		margin-left: var(--s-2);
		padding: var(--s-h) var(--s-2);
		border-radius: var(--r-xs);
		background: var(--sf2);
		font-family: var(--mono);
		font-size: var(--t-xs);
		font-weight: var(--w-normal, 400);
		color: var(--ink2);
	}
	.pick {
		display: inline-flex;
		align-items: center;
		gap: var(--s-2);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		color: var(--pub-ink);
	}
	.long {
		display: none;
	}
	@media (min-width: 480px) {
		.long {
			display: inline;
		}
	}
	@media (hover: hover) {
		.date:hover {
			background: var(--sf2);
		}
	}
	.date:focus-visible,
	.any:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 3px;
	}
	.empty {
		margin: 0;
		font-size: var(--t-base);
		line-height: var(--lh-body);
		color: var(--ink2);
	}
	.any {
		justify-self: start;
		display: inline-flex;
		align-items: center;
		gap: var(--s-2);
		min-height: 44px;
		font-weight: var(--w-semi);
		color: var(--pub-ink);
		text-underline-offset: 0.2em;
	}

	/* ---------- The path that follows ---------- */
	.path {
		display: grid;
		gap: var(--s-3);
		min-width: 0;
	}
	.path h3 {
		margin: 0;
		color: var(--pub-quiet);
		font-weight: var(--w-normal, 400);
	}
	.stages {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: 0;
		border-top: var(--ring-w-1) solid var(--pub-rule);
	}
	.stages li {
		display: grid;
		gap: var(--s-h);
		padding-block: var(--s-3);
		border-bottom: var(--ring-w-1) solid var(--pub-rule);
	}
	.stages .when {
		color: var(--pub-quiet);
	}
	.pt {
		font-size: var(--t-lg);
		font-weight: var(--w-semi);
		line-height: var(--lh-head);
	}
	.ptext {
		font-size: var(--t-base);
		line-height: var(--lh-body);
		color: var(--ink2);
	}

	@media (min-width: 720px) {
		.stages {
			grid-template-columns: repeat(3, minmax(0, 1fr));
			column-gap: var(--pub-grid-gap);
		}
		.stages li {
			border-bottom: 0;
			padding-top: var(--s-4);
		}
	}
	@media (min-width: 1024px) {
		.sheet {
			grid-template-columns: minmax(0, 7fr) minmax(0, 5fr);
			column-gap: var(--pub-stack-2);
			align-items: start;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.date {
			transition: none;
		}
	}
</style>
