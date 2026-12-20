<script lang="ts">
	import { jobName } from '#lib/catalog.js';
	// The shot list as people use it on the day (docs/DESIGN.md "Shot lists"). It draws the shoot's
	// plain-text brief through the ONE reader (`parseShotList`, src/lib/shot-list.ts): section
	// headings with their time in tabular figures, a fixed chip column (Photo, Video, Both, Detail:
	// icon, hue and word from semantics.ts) so the words align and a wrapped line hangs under the
	// words, quiet notes for the words in brackets, a star and "Must have" for a must-have, and an
	// optional "Show: All, Photo, Video" filter with counts that starts on the viewer's job.
	// With `ticks` it also draws the progress line and, when `canTick`, each row is one tap
	// target (a checkbox button, 44px on touch) that calls `onTick(key, on)`: the page does the
	// write (src/lib/server/shot-ticks.ts). A tick made by someone else reads "Got by Sam". Words
	// only, never red; a shot not got yet is neutral. Each heading says how many of its shots are
	// got, "Left to get" hides the ones that are, and a wide list reads in two columns.
	import { Chip, ChipRow, ProgressBar, StatusChip } from '#lib/components/ui/index.js';
	import Icon from '#lib/components/Icon.svelte';
	import {
		allShots,
		hasJobTags,
		parseShotList,
		sectionAt,
		shotCounts,
		shotShows,
		type Shot,
		type ShotFilter,
		type ShotTag
	} from '#lib/shot-list.js';

	let {
		brief,
		job = null,
		ticks,
		canTick = false,
		onTick,
		busyKey = null,
		now = null,
		label = 'Shot list'
	}: {
		/** The shoot's plain-text brief. */
		brief: string;
		/** The viewer's job: the filter starts here (null: All). */
		job?: 'photo' | 'video' | null;
		/** Shot key to who got it (first name) and whether it was the viewer. Omit for no progress. */
		ticks?: Record<string, { who: string; mine: boolean }>;
		/** The viewer holds a live spot on the shoot. */
		canTick?: boolean;
		/** Tick (`on`) or untick a shot; the page writes it. */
		onTick?: (key: string, on: boolean) => void;
		/** A shot whose tick is being saved. */
		busyKey?: string | null;
		/** Clock time ("16:30" or minutes after midnight): lights the section that fits it. */
		now?: string | number | null;
		/** Accessible name of the list. */
		label?: string;
	} = $props();

	const sections = $derived(parseShotList(brief));
	const counts = $derived(shotCounts(sections));
	const jobTags = $derived(hasJobTags(sections));
	let picked = $state<ShotFilter | null>(null);
	const filter = $derived<ShotFilter>(picked ?? (jobTags && job ? job : 'all'));
	const live = $derived(now === null ? null : sectionAt(sections, now));

	const shown = $derived(allShots(sections).filter((s) => shotShows(s, filter)));
	const got = $derived(ticks ? shown.filter((s) => ticks[s.key]).length : 0);
	const mustLeft = $derived(ticks ? shown.filter((s) => s.must && !ticks[s.key]).length : 0);
	const countWords = $derived(
		got === shown.length
			? `All ${got} got`
			: `${got} of ${shown.length} got${mustLeft ? `, ${mustLeft} must have left` : ''}`
	);
	// "Left to get": the ones already got step out of the way.
	let leftOnly = $state(false);
	const inView = (s: Shot) => shotShows(s, filter) && !(leftOnly && ticks?.[s.key]);

	const STATE: Record<ShotTag, string> = {
		photo: 'job-photo',
		video: 'job-video',
		both: 'shot-both',
		detail: 'shot-detail'
	};
	const FILTERS: { value: ShotFilter; label: string }[] = [
		{ value: 'all', label: 'All' },
		{ value: 'photo', label: jobName('photo') },
		{ value: 'video', label: jobName('video') }
	];

	const gotBy = (s: Shot) => ticks?.[s.key];
	// People type a line in lower case after its tag; it reads as a sentence here.
	const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
	const words = (s: Shot) => cap(s.text);
	// A note that ends the line goes on a line of its own, so the shot itself is quick to read.
	const under = (s: Shot, i: number) => i > 0 && i === s.parts.length - 1;
</script>

{#snippet text(s: Shot)}
	{#each s.parts as p, i (i)}<span class:note={p.note} class:under={p.note && under(s, i)}>
			{i ? p.text : cap(p.text)}
		</span>{/each}
{/snippet}

{#snippet meta(s: Shot)}
	{@const g = gotBy(s)}
	{#if s.must || g}
		<span class="meta">
			{#if s.must}<StatusChip state="shot-must" variant="text" />{/if}
			{#if g}<span class="got">Got by {g.mine ? 'you' : g.who}</span>{/if}
		</span>
	{/if}
{/snippet}

{#snippet body(s: Shot)}
	{#if s.tag}<span class="tag"><StatusChip state={STATE[s.tag]} /></span>{/if}
	<span class="line">{@render text(s)}</span>
	{@render meta(s)}
{/snippet}

{#if sections.length}
	<div class="sl">
		{#if ticks}
			<ProgressBar value={got} max={shown.length} label="Shots" unit="got" count={countWords} />
		{/if}
		{#if jobTags || ticks}
			<div class="filter">
				<ChipRow label="Which shots" wrap>
					{#if jobTags}
						{#each FILTERS as f (f.value)}
							<Chip
								label={f.label}
								count={counts[f.value]}
								selected={filter === f.value}
								onclick={() => (picked = f.value)}
							/>
						{/each}
					{/if}
					{#if ticks && (got || leftOnly)}
						<Chip
							label="Left to get"
							count={shown.length - got}
							selected={leftOnly}
							onclick={() => (leftOnly = !leftOnly)}
						/>
					{/if}
				</ChipRow>
			</div>
		{/if}
		{#if leftOnly && got === shown.length}
			<p class="all">That is every shot on this list. Well done.</p>
		{/if}
		<div class="secs">
			{#each sections as sec (sec.index)}
				{@const ofJob = sec.shots.filter((s) => shotShows(s, filter))}
				{@const secGot = ticks ? ofJob.filter((s) => ticks[s.key]).length : 0}
				{@const rows = ofJob.filter(inView)}
				{#if rows.length || (sec.heading && !sec.shots.length && !leftOnly)}
					<section class="sec" class:now={live === sec} aria-label={sec.heading ?? label}>
						{#if sec.heading}
							<h4 class="head">
								{#if sec.time}<span class="time">{sec.time.label}</span>{/if}
								{#if sec.title}<span class="title">{sec.title}</span>{/if}
								{#if live === sec}<StatusChip label="Now" tone="info" />{/if}
								{#if ticks && ofJob.length}
									<span class="n">
										{secGot === ofJob.length ? 'All got' : `${secGot} of ${ofJob.length}`}
									</span>
								{/if}
							</h4>
						{/if}
						<ul class="rows" aria-label={sec.heading ?? label}>
							{#each rows as s (s.key)}
								{@const g = gotBy(s)}
								<li class:done={!!g}>
									{#if canTick && onTick}
										<button
											type="button"
											class="row tickable"
											role="checkbox"
											aria-checked={!!g}
											aria-label={`${words(s)}${g ? `, got by ${g.mine ? 'you' : g.who}` : ''}`}
											disabled={busyKey === s.key}
											onclick={() => onTick(s.key, !g)}
										>
											<span class="box" aria-hidden="true">
												{#if g}<Icon name="check" size={16} stroke={2.8} />{/if}
											</span>
											{@render body(s)}
										</button>
									{:else}
										<div class="row" class:bare={!ticks}>
											{#if ticks}
												<span class="box" aria-hidden="true">
													{#if g}<Icon name="check" size={16} stroke={2.8} />{/if}
												</span>
											{/if}
											{@render body(s)}
										</div>
									{/if}
								</li>
							{/each}
						</ul>
					</section>
				{/if}
			{/each}
		</div>
	</div>
{/if}

<style>
	.sl {
		display: grid;
		gap: var(--s-3);
		min-width: 0;
		/* The fixed column the chips sit in, so every shot's words start on one line. */
		--chip-col: 6.5em;
		container: shotlist / inline-size;
	}
	.filter {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		flex-wrap: wrap;
	}
	.all {
		margin: 0;
		color: var(--ink2);
	}
	.secs {
		display: grid;
		gap: var(--s-4);
		min-width: 0;
	}
	.sec {
		display: grid;
		gap: var(--s-1);
		min-width: 0;
		break-inside: avoid;
	}
	.head {
		display: flex;
		align-items: baseline;
		flex-wrap: wrap;
		gap: var(--s-2);
		margin: 0;
		padding-block: var(--s-2) var(--s-1);
		border-bottom: 1px solid var(--ln);
		font-size: var(--t-md);
		font-weight: var(--w-semi);
	}
	.n {
		margin-inline-start: auto;
		color: var(--ink2);
		font-size: var(--t-sm);
		font-weight: var(--w-medium);
		font-variant-numeric: tabular-nums;
	}
	.time {
		font-variant-numeric: tabular-nums;
		font-family: var(--font-num);
		color: var(--ink2);
		font-weight: var(--w-semi);
	}
	.rows {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
	}
	li {
		border-top: 1px solid var(--ln);
	}
	li:first-child {
		border-top: 0;
	}
	.row {
		display: grid;
		grid-template:
			'box tag line' auto
			'box . meta' auto / auto var(--chip-col) minmax(0, 1fr);
		align-items: start;
		gap: var(--s-1) var(--s-3);
		width: 100%;
		min-height: var(--btn-h-sm);
		padding: var(--s-2) 0;
		border: 0;
		background: none;
		color: inherit;
		font: inherit;
		text-align: left;
	}
	.row.bare {
		grid-template:
			'tag line' auto
			'. meta' auto / var(--chip-col) minmax(0, 1fr);
	}
	.tickable {
		cursor: pointer;
		border-radius: var(--r-sm);
	}
	.tickable:hover {
		background: var(--well);
	}
	.tickable:disabled {
		cursor: progress;
	}
	@media (pointer: coarse) {
		.row {
			min-height: var(--tap);
		}
	}
	.box {
		display: inline-grid;
		place-items: center;
		width: var(--s-6);
		height: var(--s-6);
		margin-top: var(--s-h);
		border: 2px solid var(--ctl);
		border-radius: var(--r-xs);
		color: var(--acc);
		background: var(--field);
	}
	.done .box {
		border-color: var(--acc);
		background: var(--accbg);
	}
	/* Got: the words step back, so the eye lands on what is left. */
	.done .line {
		color: var(--ink2);
	}
	.box {
		grid-area: box;
	}
	.tag {
		grid-area: tag;
		min-width: 0;
	}
	.line {
		grid-area: line;
		min-width: 0;
		line-height: var(--lh-body);
		overflow-wrap: anywhere;
	}
	.note {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.under {
		display: block;
	}
	.meta {
		grid-area: meta;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2);
		font-size: var(--t-xs);
		color: var(--ink2);
	}
	.got {
		font-weight: var(--w-semi);
	}
	/* A narrow list (a phone, the side panel): the words take the whole width and the chip goes
	   under them, beside "Must have" and who got it. */
	@container shotlist (max-width: 30rem) {
		.row {
			grid-template:
				'box line line' auto
				'box tag meta' auto / auto auto minmax(0, 1fr);
		}
		.row.bare {
			grid-template:
				'line line' auto
				'tag meta' auto / auto minmax(0, 1fr);
		}
		.row:not(:has(.tag)) .meta {
			grid-column-start: tag;
		}
		.meta {
			align-self: center;
		}
	}
	/* A wide one reads in two columns, so the day fits with less scrolling. */
	@container shotlist (min-width: 56rem) {
		.secs {
			display: block;
			columns: 2;
			column-gap: var(--s-8);
		}
		.sec + .sec {
			margin-top: var(--s-4);
		}
	}
</style>
