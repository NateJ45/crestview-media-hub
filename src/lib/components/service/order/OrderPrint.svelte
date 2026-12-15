<script lang="ts">
	// A sent order of service on one sheet of paper (docs/SERVICE-PAGE-PLAN.md section 4 "The
	// email"): the print page at /go/order/<token>. The rows are the stored copy of one send, drawn
	// by the same `sentRows` as the email. Only what a leader typed: no cues, no file words, no
	// lyrics, and no links into the hub. A Print button for the screen, hidden on paper.
	import { longDate } from '#lib/team.js';
	import { Button } from '#lib/components/ui/index.js';
	import type { SentRow } from '#lib/order-send.js';

	let {
		about,
		rows,
		total,
		note
	}: {
		about: { title: string; date: string; time: string | null };
		rows: SentRow[];
		total: string;
		note: string;
	} = $props();

	const when = $derived(`${longDate(about.date)}${about.time ? `, ${about.time}` : ''}`);
	const startsSection = (i: number) => i === 0 || rows[i - 1].section !== rows[i].section;
</script>

<main class="sheet">
	<header class="head">
		<p class="eyebrow">Order of service</p>
		<h1>{about.title}</h1>
		<p class="when">{when}</p>
		<div class="print">
			<Button icon="print" variant="secondary" onclick={() => window.print()}>Print</Button>
		</div>
	</header>
	{#if note}<p class="note">{note}</p>{/if}
	<table class="order">
		<thead>
			<tr>
				<th scope="col">Start</th><th scope="col">Item</th><th scope="col">Leads</th><th
					scope="col"
				>
					Length
				</th>
			</tr>
		</thead>
		<tbody>
			{#each rows as r, i (i)}
				{#if r.section && startsSection(i)}
					<tr class="sec"><th colspan="4" scope="rowgroup">{r.section}</th></tr>
				{/if}
				<tr>
					<td class="start">{r.start}</td>
					<td class="title">
						{r.title}{#if r.key}<span class="key"> ({r.key})</span>{/if}
						{#each r.notes as n (n.team)}
							<span class="tnote"><b>{n.team}:</b> {n.text}</span>
						{/each}
					</td>
					<td>{r.who}</td>
					<td class="len">{r.length}</td>
				</tr>
			{/each}
		</tbody>
	</table>
	{#if total}<p class="total">{total}</p>{/if}
</main>

<style>
	.sheet {
		max-width: 48rem;
		margin: 0 auto;
		padding: var(--s-6) var(--gutter);
		color: var(--ink);
	}
	.head {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		column-gap: var(--s-4);
		margin-bottom: var(--s-4);
	}
	.head > :not(.print) {
		grid-column: 1;
	}
	.print {
		grid-column: 2;
		grid-row: 1 / span 3;
		align-self: start;
	}
	.eyebrow {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-xs);
		font-weight: var(--w-bold);
		letter-spacing: var(--track-caps);
		text-transform: uppercase;
	}
	h1 {
		margin: var(--s-1) 0 0;
		font-size: var(--t-xl);
	}
	.when {
		margin: var(--s-1) 0 0;
		color: var(--ink2);
	}
	.note {
		margin: 0 0 var(--s-4);
		padding-inline-start: var(--s-3);
		border-inline-start: 3px solid var(--acc);
	}
	.order {
		width: 100%;
		border-collapse: collapse;
		font-size: var(--t-sm);
	}
	th,
	td {
		padding: var(--s-2) var(--s-2) var(--s-2) 0;
		border-bottom: 1px solid var(--ln);
		text-align: start;
		vertical-align: top;
	}
	thead th {
		color: var(--ink2);
		font-size: var(--t-xs);
		font-weight: var(--w-bold);
		letter-spacing: var(--track-caps);
		text-transform: uppercase;
	}
	.sec th {
		padding-top: var(--s-4);
		color: var(--ink2);
		font-size: var(--t-xs);
		font-weight: var(--w-bold);
		letter-spacing: var(--track-caps);
		text-transform: uppercase;
	}
	.start,
	.len {
		white-space: nowrap;
		font-variant-numeric: tabular-nums;
	}
	.title {
		font-weight: var(--w-bold);
	}
	.key {
		color: var(--ink2);
		font-weight: var(--w-regular);
	}
	.tnote {
		display: block;
		color: var(--ink2);
		font-weight: var(--w-regular);
	}
	.total {
		margin: var(--s-3) 0 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	@media print {
		.print {
			display: none;
		}
		.sheet {
			max-width: none;
			padding: 0;
			color: #000; /* raw-ok: paper is always black on white */
		}
	}
</style>
