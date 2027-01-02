<script lang="ts">
	// A course's outline (polish 2026-12-05): the lessons in order, then the final exam, as one
	// path of stops joined by a line that fills in as you go. Each row is one link: the stop (the
	// number, a check when done, the medal for the exam), the title and its one line, and at the
	// right end a fixed column with the state in words ("Done", "Up next") over the minutes, so
	// every row lines up. `compact` is the outline beside a lesson's text: titles only, the
	// lesson you are reading marked "Reading" with `aria-current`.
	// Picks: Magnific Academy's episode list (minutes in a right column), Canva Design School's
	// numbered lessons, Duolingo's path of stops.
	import Icon from '#lib/components/Icon.svelte';
	import { SegMeter } from '#lib/components/ui/index.js';

	let {
		base,
		lessons,
		nextId,
		passed,
		questions,
		pool,
		passMark,
		best = null,
		tries = 0,
		current = null,
		compact = false,
		meter = null
	}: {
		base: string;
		lessons: {
			id: string;
			n: number;
			title: string;
			summary?: string;
			minutes: number;
			videos?: number;
			done: boolean;
		}[];
		nextId: string | null;
		passed: boolean;
		questions: number;
		/** The whole pool when a try draws fewer. */
		pool?: number;
		passMark: number;
		/** Your own best exam score, if you have tried it. */
		best?: number | null;
		tries?: number;
		/** The lesson on screen (compact outline beside a lesson). */
		current?: string | null;
		compact?: boolean;
		/** Draw the course's thin meter over the path, labelled with this (the course title). */
		meter?: string | null;
	} = $props();
	const doneCount = $derived(lessons.filter((l) => l.done).length);

	/** With a video in every lesson it is said once, over the list; else on the lessons that have one. */
	const allVideos = $derived(!compact && lessons.length > 1 && lessons.every((l) => l.videos));
	const examNext = $derived(!nextId && !passed);
	const examLine = $derived(
		`${questions} questions${pool && pool !== questions ? ` from a pool of ${pool}` : ''}, ${passMark}% passes`
	);
</script>

{#if meter}
	<div class="meter">
		<SegMeter value={doneCount} max={lessons.length} label={meter} unit="lessons done" thin />
	</div>
{/if}
{#if allVideos}<p class="every">Every lesson has a Churchfront video with it.</p>{/if}
<ol class="path" class:compact role="list">
	{#each lessons as l (l.id)}
		{@const here = l.id === current}
		<li class:next={l.id === nextId && !here} class:done={l.done} class:here>
			<a href="{base}/{l.id}" aria-current={here ? 'page' : undefined}>
				<span class="stop" aria-hidden="true">
					{#if l.done}<Icon name="check" size={compact ? 14 : 18} />{:else}{l.n}{/if}
				</span>
				<span class="body">
					<span class="title">{l.title}</span>
					{#if !compact && l.summary}<span class="sum">{l.summary}</span>{/if}
					{#if !compact && l.videos && !allVideos}
						<span class="sum">With a Churchfront video</span>
					{/if}
				</span>
				<span class="end">
					{#if here && !l.done}<span class="word now">Reading</span>
					{:else if l.done}<span class="word ok">Done</span>
					{:else if l.id === nextId}<span class="word up">Up next</span>{/if}
					{#if !compact}<span class="min">{l.minutes} min</span>{/if}
				</span>
			</a>
		</li>
	{/each}
	<li class="exam" class:next={examNext} class:done={passed}>
		<a href="{base}/quiz">
			<span class="stop" aria-hidden="true">
				<Icon name="medal" size={compact ? 16 : 20} stroke={passed ? 2 : 1.5} />
			</span>
			<span class="body">
				<span class="title">Final exam</span>
				{#if !compact}<span class="sum">
						{examLine}. No timer, take it as often as you like.
					</span>{/if}
			</span>
			<span class="end">
				{#if passed}<span class="word ok">Passed</span>
				{:else if examNext}<span class="word up">Up next</span>{/if}
				{#if !compact && best !== null}
					<span class="min">Best {best}%{tries > 1 ? `, ${tries} tries` : ''}</span>
				{/if}
			</span>
		</a>
	</li>
</ol>

<style>
	.meter {
		padding: var(--s-4) var(--card-pad) var(--s-2);
	}
	.every {
		margin: 0;
		padding: var(--s-4) var(--card-pad) 0;
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	.path {
		--stop: 40px;
		margin: 0;
		padding: var(--s-2) 0;
		list-style: none;
	}
	.path.compact {
		--stop: 28px;
		padding: var(--s-1) 0;
	}
	li {
		position: relative;
	}
	/* The connector from this stop down to the next one (done = ok colour). */
	li:not(:last-child)::after {
		content: '';
		position: absolute;
		left: calc(var(--card-pad) + var(--stop) / 2 - 1.5px); /* raw-ok: centres the 3px line */
		top: calc(var(--s-3) + var(--stop));
		bottom: calc(-1 * var(--s-3));
		width: 3px;
		border-radius: var(--r-hair);
		background: var(--ln);
		z-index: 0;
	}
	li.done:not(:last-child)::after {
		background: var(--ok);
	}
	a {
		position: relative;
		z-index: 1;
		display: grid;
		grid-template-columns: var(--stop) minmax(0, 1fr) auto;
		align-items: start;
		gap: var(--s-4);
		padding: var(--s-3) var(--card-pad);
		min-height: var(--row-list);
		color: var(--ink);
		text-decoration: none;
		transition: background-color var(--dur-1) var(--press);
	}
	.compact a {
		gap: var(--s-3);
		align-items: center;
		padding-block: var(--s-2);
		min-height: var(--row-table);
	}
	a:hover,
	a:focus-visible {
		background: var(--sf2);
	}
	.next a {
		background: var(--youbg);
	}
	.here a {
		background: var(--accbg);
	}
	.stop {
		display: grid;
		place-items: center;
		width: var(--stop);
		height: var(--stop);
		border-radius: 50%;
		border: 3px solid var(--ln);
		background: var(--sf);
		font-weight: var(--w-bold);
		font-size: var(--t-sm);
		color: var(--ink2);
		font-variant-numeric: tabular-nums;
		transition:
			background-color var(--dur-2) var(--ease-out),
			border-color var(--dur-2) var(--ease-out);
	}
	.compact .stop {
		border-width: 2px;
		font-size: var(--t-xs);
	}
	.done .stop {
		border-color: var(--ok);
		background: var(--ok);
		color: var(--sf);
	}
	.next .stop,
	.here .stop {
		border-color: var(--acc);
		color: var(--acc);
		box-shadow: 0 0 0 4px var(--accbg); /* raw-ok: a soft halo round the current stop */
	}
	/* The lesson on screen that is already done: the check stays, the accent ring says "here". */
	.here.done .stop {
		border-color: var(--ok);
		background: var(--ok);
		color: var(--sf);
	}
	.body {
		min-width: 0;
		display: grid;
		gap: var(--s-h);
		align-self: center;
	}
	.title {
		font-weight: var(--w-semi);
		overflow-wrap: anywhere;
	}
	.compact .title {
		font-size: var(--t-sm);
	}
	.done .title {
		color: var(--ink2);
	}
	.here .title {
		color: var(--ink);
	}
	.sum {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	/* A fixed right column: the state word over the minutes, right aligned so rows line up. */
	.end {
		display: grid;
		justify-items: end;
		gap: var(--s-h);
		align-self: center;
		text-align: right;
		min-width: 4.5rem; /* raw-ok: the longest word ("Up next") over "12 min" */
	}
	.compact .end {
		min-width: 0;
	}
	.word {
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
		white-space: nowrap;
	}
	.word.ok {
		color: var(--ok);
	}
	.word.up,
	.word.now {
		color: var(--acc);
	}
	.min {
		color: var(--ink2);
		font-size: var(--t-sm);
		font-variant-numeric: tabular-nums;
		white-space: nowrap;
	}
	@media (max-width: 479.98px) {
		.path:not(.compact) .sum {
			display: none;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.stop,
		a {
			transition: none;
		}
	}
</style>
