<script lang="ts">
	// The plan sheet: one page a leader can print or save as a PDF for a meeting. The name and stage,
	// the room as it is today and as it would be with this plan, the parts, what to check first and
	// the link to the shopping sheet. No prices and no names of volunteers. Letter landscape.
	import { Button } from '#lib/components/ui/index.js';
	import { GEAR_KIND_WORDS } from '#lib/gear.js';
	import { STATUS_WORD, boxName, textVersion, viewAs, type ViewMap } from '#lib/gear-map.js';
	import { STAGE_WORDS, type GearPlan } from '#lib/gear-plan.js';
	import { partsList } from '#lib/gear-cables.js';
	import MapCanvas from './MapCanvas.svelte';
	import PartsList from './PartsList.svelte';

	let {
		plan,
		map,
		room,
		printed
	}: { plan: GearPlan; map: ViewMap; room: string; printed: string } = $props();

	const before = $derived(viewAs(map, 'today'));
	const after = $derived(viewAs(map, 'plans', plan.id));
	const rows = $derived(textVersion(after));
	const list = $derived(partsList(map, plan.id));
	/** The boxes this plan adds or retires, with how each connects. */
	const parts = $derived(
		rows.filter((r) => r.box.planId === plan.id && r.box.status !== 'installed')
	);
	const kindWords = (b: ViewMap['boxes'][number]) =>
		b.gear ? GEAR_KIND_WORDS[b.gear.kind] : 'Label';
	const hookups = (r: (typeof rows)[number]) =>
		[...r.from.map((n) => `From ${n.name}`), ...r.to.map((n) => `To ${n.name}`)].join(', ') ||
		'Not connected yet';
</script>

<article class="sheet">
	<header>
		<div>
			<p class="eyebrow">Booth plan · {room}</p>
			<h1>{plan.name}</h1>
			<p class="meta">
				{STAGE_WORDS[plan.stage]} · printed {printed} · map last saved {map.updatedAt.slice(0, 10)}
			</p>
		</div>
		<span class="screen-only">
			<Button icon="print" variant="secondary" onclick={() => window.print()}>
				Print or save as PDF
			</Button>
		</span>
	</header>

	<section class="pair" aria-label="The room before and after">
		<figure>
			<figcaption>Today</figcaption>
			<MapCanvas map={before} still />
		</figure>
		<figure>
			<figcaption>With this plan</figcaption>
			<MapCanvas map={after} still />
		</figure>
	</section>

	{#if plan.notes}
		<section>
			<h2>Notes</h2>
			<p class="notes">{plan.notes}</p>
		</section>
	{/if}

	<div class="lower">
		<section>
			<h2>Parts</h2>
			{#if parts.length}
				<table>
					<thead>
						<tr>
							<th scope="col">Part</th><th scope="col">What it is</th><th scope="col">
								Connections
							</th>
						</tr>
					</thead>
					<tbody>
						{#each parts as r (r.box.id)}
							<tr>
								<th scope="row">
									{boxName(r.box)}<span class="state">{STATUS_WORD[r.box.status]}</span>
								</th>
								<td>{kindWords(r.box)}</td>
								<td>{hookups(r)}</td>
							</tr>
						{/each}
					</tbody>
				</table>
			{:else}
				<p class="notes">No boxes are tied to this plan yet.</p>
			{/if}
		</section>

		<section>
			<h2>To check before ordering</h2>
			{#if plan.checkList.length}
				<ul class="checks">
					{#each plan.checkList as c (c.id)}
						<li>
							<span class="box" aria-hidden="true">{c.doneAt ? '✓' : ''}</span>
							<span>{c.text}<span class="state">{c.doneAt ? 'Checked' : 'Not yet'}</span></span>
						</li>
					{/each}
				</ul>
			{:else}
				<p class="notes">Nothing to check yet.</p>
			{/if}
			{#if plan.sheetUrl}
				<h2>Shopping sheet</h2>
				<p class="notes"><a href={plan.sheetUrl} rel="noopener noreferrer">{plan.sheetUrl}</a></p>
			{/if}
		</section>
	</div>

	<section aria-label="Parts list">
		<h2>Parts list</h2>
		<PartsList {list} />
	</section>
</article>

<style>
	@page {
		size: letter landscape;
		margin: 0.5in;
	}
	.sheet {
		display: grid;
		gap: var(--s-4);
		max-width: 80rem;
		margin-inline: auto;
	}
	header {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		align-items: flex-start;
		gap: var(--s-3);
	}
	header > div {
		flex: 1 1 16rem;
		min-width: 0;
	}
	h1 {
		margin: 0;
		font-size: var(--t-xl);
	}
	h2 {
		margin: 0 0 var(--s-2);
		font-size: var(--t-md);
	}
	.eyebrow,
	.meta {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.pair {
		display: grid;
		gap: var(--s-3);
		grid-template-columns: minmax(0, 1fr);
	}
	@media (min-width: 1024px), print {
		.pair,
		.lower {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}
	figure {
		margin: 0;
		min-width: 0;
	}
	figcaption {
		font-weight: var(--w-semi);
		margin-bottom: var(--s-2);
	}
	.lower {
		display: grid;
		gap: var(--s-4);
		grid-template-columns: minmax(0, 1fr);
		align-items: start;
	}
	table {
		width: 100%;
		border-collapse: collapse;
	}
	th,
	td {
		padding: var(--s-2);
		text-align: left;
		vertical-align: top;
		border-bottom: 1px solid var(--ln);
	}
	thead th {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.state {
		display: block;
		color: var(--ink2);
		font-size: var(--t-sm);
		font-weight: var(--w-regular);
	}
	.checks {
		display: grid;
		gap: var(--s-2);
		margin: 0 0 var(--s-3);
		padding: 0;
		list-style: none;
	}
	.checks li {
		display: flex;
		gap: var(--s-2);
		align-items: flex-start;
	}
	.box {
		display: inline-grid;
		place-items: center;
		flex: none;
		width: 1.25rem;
		height: 1.25rem;
		border: 2px solid var(--ink);
		border-radius: var(--r-sm);
	}
	.notes {
		margin: 0 0 var(--s-3);
		white-space: pre-wrap;
		overflow-wrap: anywhere;
	}
	@media print {
		.sheet {
			max-width: none;
			gap: var(--s-3);
		}
		.pair,
		.lower,
		tr,
		li {
			break-inside: avoid;
		}
	}
</style>
