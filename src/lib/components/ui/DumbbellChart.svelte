<script lang="ts" generics="T extends DumbbellRow">
	// One row per person: last year as a hollow ring, this year as a filled dot, a line between,
	// on a track from 0 to `max` days. The dot's colour is the pace tone and the words at the
	// end ("34 Sundays", "Up to 1 in 2") say the same, so colour is never alone. Dashed guides
	// mark 1 in 3 and 1 in 2 of the year, named in the key. People who left are greyed, last
	// year only, with "left". HTML, not canvas; screen readers get the same numbers as a table.
	import type { Snippet } from 'svelte';
	import type { DumbbellRow } from './dumbbell.js';

	let {
		rows,
		max,
		guides = [],
		caption,
		thisLabel = 'This year',
		prevLabel = 'Last year',
		badge
	}: {
		rows: readonly T[];
		/** The end of the track, in days. */
		max: number;
		/** Dashed lines, in days, each named in the key ("1 in 3"). */
		guides?: { at: number; label: string }[];
		/** What the chart shows, for the table caption. */
		caption: string;
		thisLabel?: string;
		prevLabel?: string;
		/** Something under a row's words, such as a Badge ("Above their max per month"). */
		badge?: Snippet<[T]>;
	} = $props();

	const pos = (n: number) => `${max > 0 ? Math.min(100, Math.max(0, (n / max) * 100)) : 0}%`;
	const days = (n: number) => `${n} ${n === 1 ? 'Sunday' : 'Sundays'}`;
	// Over the line is amber with its words, never red: red is for status (Live) only.
	const tone = { info: 'var(--sky)', warn: 'var(--warn)', bad: 'var(--warn)' };
</script>

<div class="dd">
	<div class="key" aria-hidden="true">
		<span><i class="ring"></i>{prevLabel}</span>
		<span><i class="dot"></i>{thisLabel}</span>
		{#each guides as g (g.label)}
			<span><i class="dash"></i>{g.label}</span>
		{/each}
	</div>

	<ul class="rows" aria-hidden="true">
		{#each rows as r, i (r.name)}
			{@const now = r.left ? null : r.current}
			{@const lo = Math.min(now ?? r.prev ?? 0, r.prev ?? now ?? 0)}
			{@const hi = Math.max(now ?? 0, r.prev ?? 0)}
			<li class="row" class:left={r.left} style:--i={Math.min(i, 20)}>
				<span class="name">{r.name}</span>
				<span class="track">
					{#each guides as g (g.label)}
						<i class="guide" style:left={pos(g.at)}></i>
					{/each}
					{#if now !== null && r.prev !== null}
						<i class="bar" style:left={pos(lo)} style:width="calc({pos(hi)} - {pos(lo)})"></i>
					{/if}
					{#if r.prev !== null}
						<i class="ring" style:left={pos(r.prev)}></i>
					{/if}
					{#if now !== null}
						<i class="dot" style:left={pos(now)} style:background={tone[r.tone]}></i>
					{/if}
				</span>
				<span class="words">
					{#if r.left}
						<strong>Left</strong>
						<span>{r.prev === null ? 'none last year' : `${days(r.prev)} last year`}</span>
					{:else}
						<strong>{days(now ?? 0)}</strong>
						<span class="pace"><i class="chip" style:background={tone[r.tone]}></i>{r.word}</span>
					{/if}
					{#if badge}<span class="badge">{@render badge(r)}</span>{/if}
				</span>
			</li>
		{/each}
	</ul>

	<table class="visually-hidden">
		<caption>{caption}</caption>
		<thead>
			<tr>
				<th scope="col">Person</th>
				<th scope="col">{prevLabel}</th>
				<th scope="col">{thisLabel}</th>
				<th scope="col">Pace</th>
			</tr>
		</thead>
		<tbody>
			{#each rows as r (r.name)}
				<tr>
					<th scope="row">{r.name}</th>
					<td>{r.prev === null ? 'None' : days(r.prev)}</td>
					<td>{r.left ? 'Off the schedule' : days(r.current ?? 0)}</td>
					<td>{r.left ? '' : r.word}{r.note ? `. ${r.note}` : ''}</td>
				</tr>
			{/each}
		</tbody>
	</table>
</div>

<style>
	.dd {
		container-type: inline-size;
		min-width: 0;
	}
	.key {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2) var(--s-4);
		margin: 0 0 var(--s-3);
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	.key span {
		display: inline-flex;
		align-items: center;
		gap: var(--s-2);
	}
	.key .ring,
	.key .dot {
		position: static;
		transform: none;
	}
	.key .dot {
		background: var(--ink2);
	}
	.key .dash {
		width: 0;
		height: 14px;
		border-left: 2px dashed var(--ln2);
	}
	.rows {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.row {
		display: grid;
		/* Fixed side columns so every row's track lines up (each row is its own grid). */
		grid-template-columns: 8rem minmax(0, 1fr) 13rem;
		align-items: center;
		gap: var(--s-1) var(--s-4);
		min-height: var(--row-list);
		padding: var(--s-2) 0;
		border-top: 1px solid var(--ln);
	}
	.row:first-child {
		border-top: 0;
	}
	.name {
		font-weight: var(--w-semi);
		color: var(--ink);
		overflow-wrap: anywhere;
	}
	.track {
		position: relative;
		height: 24px;
		min-width: 0;
	}
	.track::before {
		content: '';
		position: absolute;
		left: 0;
		right: 0;
		top: 50%;
		height: 2px;
		margin-top: -1px;
		border-radius: var(--r-hair);
		background: var(--sf2);
	}
	.guide {
		position: absolute;
		top: calc(var(--s-2) * -1);
		bottom: calc(var(--s-2) * -1);
		border-left: 2px dashed var(--ln2);
	}
	.bar {
		position: absolute;
		top: 50%;
		height: 3px;
		margin-top: -1.5px; /* raw-ok: half of the 3px bar */
		background: var(--ink3);
		border-radius: var(--r-hair);
	}
	.ring,
	.dot {
		position: absolute;
		top: 50%;
		width: 14px;
		height: 14px;
		border-radius: 50%;
		transform: translate(-50%, -50%);
		display: inline-block;
		box-sizing: border-box;
	}
	.ring {
		border: 2px solid var(--ink3);
		background: var(--sf);
	}
	.dot {
		box-shadow: var(--ring-gap);
	}
	.words {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: 0 var(--s-2);
		font-variant-numeric: tabular-nums;
	}
	.words strong {
		color: var(--ink);
		font-weight: var(--w-bold);
	}
	.words > span {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.pace {
		display: inline-flex;
		align-items: center;
		gap: var(--s-1);
	}
	.chip {
		width: 8px;
		height: 8px;
		border-radius: 50%;
		display: inline-block;
	}
	.badge {
		flex-basis: 100%;
		margin-top: var(--s-1);
	}
	.left .name,
	.left .words strong {
		color: var(--ink3);
	}

	@media (prefers-reduced-motion: no-preference) {
		.track .dot,
		.track .bar {
			animation: dd-in var(--dur-2) var(--ease-out) both;
			animation-delay: calc(var(--i) * 12ms);
		}
	}
	@keyframes dd-in {
		from {
			opacity: 0;
		}
	}
	/* Dashboards build in (DESIGN.md): the first visit stretches each bar from left to right,
	   row by row, after the card rises, then this year's dot lands; later visits draw it at once. */
	:global(html[data-build='in']) .track .bar {
		transform-origin: left;
		animation: dd-grow var(--build-draw) var(--ease-out) backwards;
		animation-delay: calc(var(--bd, 0ms) + var(--build-data) + var(--i) * 30ms);
	}
	:global(html[data-build='in']) .track .dot {
		animation: dd-land var(--dur-2) var(--ease-out) backwards;
		animation-delay: calc(var(--bd, 0ms) + var(--build-data) + var(--i) * 30ms + 240ms);
	}
	:global(html[data-build='still']) :is(.track .dot, .track .bar) {
		animation: none;
	}
	@keyframes dd-grow {
		from {
			transform: scaleX(0);
		}
	}
	@keyframes dd-land {
		from {
			opacity: 0;
			scale: 0.4;
		}
	}

	/* Narrow cards (phones): the name and the words above the track. */
	@container (max-width: 520px) {
		.row {
			grid-template-columns: minmax(4.5rem, 1fr) minmax(0, auto);
			grid-template-areas: 'name words' 'track track';
			padding: var(--s-3) 0 var(--s-2);
		}
		.name {
			grid-area: name;
		}
		.words {
			grid-area: words;
			justify-content: flex-end;
			text-align: right;
		}
		.track {
			grid-area: track;
		}
		.badge {
			display: flex;
			justify-content: flex-end;
		}
	}
</style>
