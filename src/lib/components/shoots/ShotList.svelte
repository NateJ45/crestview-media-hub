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
	// only, never red; a shot not got yet is neutral.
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
	const words = (s: Shot) => s.text;
</script>

{#snippet text(s: Shot)}
	{#each s.parts as p, i (i)}<span class:note={p.note}>{p.text}</span>{/each}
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
	<span class="tag">
		{#if s.tag}<StatusChip state={STATE[s.tag]} />{/if}
	</span>
	<span class="words">
		<span class="line">{@render text(s)}</span>
		{@render meta(s)}
	</span>
{/snippet}

{#if sections.length}
	<div class="sl">
		{#if ticks}
			<ProgressBar
				value={got}
				max={shown.length}
				label="Shots"
				unit="got"
				count={`${got} of ${shown.length} got`}
			/>
		{/if}
		{#if jobTags}
			<div class="filter">
				<span class="show" id="sl-show">Show</span>
				<ChipRow label="Which shots" wrap>
					{#each FILTERS as f (f.value)}
						<Chip
							label={f.label}
							count={counts[f.value]}
							selected={filter === f.value}
							onclick={() => (picked = f.value)}
						/>
					{/each}
				</ChipRow>
			</div>
		{/if}
		{#each sections as sec (sec.index)}
			{@const rows = sec.shots.filter((s) => shotShows(s, filter))}
			{#if rows.length || (sec.heading && !sec.shots.length)}
				<section class="sec" class:now={live === sec} aria-label={sec.heading ?? label}>
					{#if sec.heading}
						<h4 class="head">
							{#if sec.time}<span class="time">{sec.time.label}</span>{/if}
							{#if sec.title}<span class="title">{sec.title}</span>{/if}
							{#if live === sec}<StatusChip label="Now" tone="info" />{/if}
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
									<div class="row">
										<span class="box" class:off={!ticks} aria-hidden="true">
											{#if g}<Icon name="check" size={16} stroke={2.8} />{/if}
										</span>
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
	/* A phone-wide list: the chip sits above the words instead of beside them, so the words keep
	   the width (they still all start at one line, beside the box). */
	@container shotlist (max-width: 30rem) {
		.row,
		.row:not(:has(.box:not(.off))) {
			grid-template-columns: auto minmax(0, 1fr);
			row-gap: var(--s-1);
		}
		.row:not(:has(.box:not(.off))) {
			grid-template-columns: minmax(0, 1fr);
		}
		.box {
			grid-row: span 2;
		}
		.tag:not(:has(*)) {
			display: none;
		}
	}
	.filter {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		flex-wrap: wrap;
	}
	.show {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.sec {
		display: grid;
		gap: var(--s-1);
	}
	.head {
		display: flex;
		align-items: baseline;
		flex-wrap: wrap;
		gap: var(--s-2);
		margin: 0;
		padding-top: var(--s-2);
		font-size: var(--t-base);
		font-weight: var(--w-semi);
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
		grid-template-columns: auto var(--chip-col) minmax(0, 1fr);
		align-items: start;
		gap: var(--s-2);
		width: 100%;
		min-height: var(--btn-h-sm);
		padding: var(--s-2) 0;
		border: 0;
		background: none;
		color: inherit;
		font: inherit;
		text-align: left;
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
	.box.off {
		display: none;
	}
	.row:not(:has(.box:not(.off))) {
		grid-template-columns: var(--chip-col) minmax(0, 1fr);
	}
	.done .box {
		border-color: var(--acc);
		background: var(--accbg);
	}
	.tag {
		display: block;
		min-width: 0;
	}
	.words {
		display: grid;
		gap: var(--s-1);
		min-width: 0;
		overflow-wrap: anywhere;
	}
	.line {
		line-height: var(--lh-body);
	}
	.note {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.meta {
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
</style>
