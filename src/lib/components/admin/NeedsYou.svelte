<script lang="ts">
	// The overview's first card: what is waiting on a coordinator, grouped by when (today, this
	// Sunday, later), each row a kind chip and one link to the place that settles it. A gap row
	// opens its cover list right here (GapCover: who could cover and why, Ask or Put in), so the
	// fix is one tap from the queue. The three count tiles at the top filter the list. "Catch up"
	// walks the queue one thing at a time and ends on a calm "Nothing waiting". Nothing waiting
	// at all is a calm "All clear".
	import { QUEUE_WHEN, type QueueItem, type QueueWhen } from '#lib/admin-queue.js';
	import type { WeekGroup } from '#lib/server/admin-data.js';
	import { Badge, Button, Card, IconTile } from '#lib/components/ui/index.js';
	import Icon from '../Icon.svelte';
	import GapCover from './GapCover.svelte';
	import { fmtDay } from '../../../routes/(admin)/admin/format.js';

	let {
		items,
		weeks = [],
		canEdit = false,
		now = 0,
		class: extra = ''
	}: {
		items: QueueItem[];
		weeks?: WeekGroup[];
		canEdit?: boolean;
		now?: number;
		class?: string;
	} = $props();

	let only = $state<QueueWhen | null>(null);
	let openKey = $state<string | null>(null);
	// Catch up: null = off, a number = the place in the shown list, past the end = finished.
	let step = $state<number | null>(null);

	const counts = $derived(
		QUEUE_WHEN.map((g) => ({ ...g, n: items.filter((i) => i.when === g.when).length }))
	);
	const shown = $derived(only ? items.filter((i) => i.when === only) : items);
	// Three lanes (today, this Sunday, later) side by side from 1100px, stacked on a phone where
	// an empty one is left out. Picking a count tile leaves only that lane, across the card.
	const groups = $derived(
		QUEUE_WHEN.filter((g) => !only || g.when === only).map((g) => ({
			...g,
			rows: shown.filter((i) => i.when === g.when)
		}))
	);
	const current = $derived(step !== null && step < shown.length ? shown[step] : null);
	const gapsFor = (date?: string) => weeks.find((w) => w.date === date)?.slots ?? [];
	// Rows about covering a job open the cover list in place: the open-job row, "can't make it"
	// and offers to cover. They are buttons, never links to somewhere else on the page.
	const COVERS = ['open', 'cant', 'offers'];
	const covers = (q: QueueItem) => COVERS.includes(q.key) && !!q.date;
	const rowId = (i: QueueItem) => `${i.key}:${i.date ?? ''}`;
	const toggleFilter = (w: QueueWhen) => {
		only = only === w ? null : w;
		step = null;
	};
	// Each group shows its first few rows; "Show n more" opens the rest. Picking one of the
	// count tiles is asking for that group, so it shows whole.
	const SHOWN = 3;
	let opened = $state<QueueWhen[]>([]);
	const open = (w: QueueWhen) => only === w || opened.includes(w);
	const rowsOf = (g: { when: QueueWhen; rows: QueueItem[] }) =>
		open(g.when) ? g.rows : g.rows.slice(0, SHOWN);
	const showAll = (w: QueueWhen) => (opened = [...opened, w]);
</script>

{#snippet kindChip(q: QueueItem)}
	<Badge tone={q.when === 'today' ? 'warn' : 'neutral'}>{q.kind}</Badge>
{/snippet}

{#snippet rowBody(q: QueueItem, flip: boolean)}
	<IconTile sem="need-{q.key}" />
	<span class="text">
		<span class="title">{q.title}</span>
		<span class="meta">{q.detail}</span>
	</span>
	<span class="chip">{@render kindChip(q)}</span>
	<span class="chev" class:flip aria-hidden="true"><Icon name="chevron" size={20} /></span>
{/snippet}

{#snippet gapBody(q: QueueItem)}
	<div class="gapbody">
		{#each gapsFor(q.date) as g, j (`${g.id}:${g.slot}`)}
			<GapCover gap={g} {canEdit} {now} lead={j === 0} />
		{:else}
			<p class="quiet">Nothing open on that Sunday any more.</p>
		{/each}
		<p class="more">
			<Button size="sm" variant="quiet" href="/admin/schedule#week-{q.date}">
				Open {fmtDay(q.date ?? '')} in the Schedule
			</Button>
		</p>
	</div>
{/snippet}

<Card
	tour="needs-you"
	class={extra}
	sem="needs"
	elevation="lifted"
	title="Needs you"
	titleId="queue"
	figure={items.length ? `${items.length} ${items.length === 1 ? 'thing' : 'things'}` : undefined}
	figureTone="warn"
	pad="flush"
>
	{#snippet action()}
		{#if items.length}
			{#if step === null}
				<Button size="sm" variant="secondary" icon="check" onclick={() => (step = 0)}>
					Catch up
				</Button>
			{:else}
				<Button size="sm" variant="quiet" onclick={() => (step = null)}>Back to the list</Button>
			{/if}
		{/if}
	{/snippet}
	{#if items.length === 0}
		<p class="calm">
			<Icon name="check" size={24} />
			<strong>All clear</strong>
			<span>Every job for the next eight weeks has a name, and nobody is waiting on you.</span>
		</p>
	{:else}
		<div class="tiles" role="group" aria-label="Show">
			{#each counts as c (c.when)}
				<button
					type="button"
					class="tile"
					class:on={only === c.when}
					class:none={c.n === 0}
					aria-pressed={only === c.when}
					disabled={c.n === 0}
					onclick={() => toggleFilter(c.when)}
				>
					<strong class="readout">{c.n}</strong>
					<span>{c.label}</span>
				</button>
			{/each}
		</div>
		{#if only && step === null}
			<p class="showing" aria-live="polite">
				Showing {QUEUE_WHEN.find((g) => g.when === only)?.label} only.
				<Button size="sm" variant="quiet" onclick={() => (only = null)}>Show everything</Button>
			</p>
		{/if}

		{#if step !== null}
			<div class="catch" aria-live="polite">
				{#if current}
					<p class="count">{step + 1} of {shown.length}</p>
					<div class="one">
						<IconTile sem="need-{current.key}" />
						<div class="what">
							{@render kindChip(current)}
							<h3>{current.title}</h3>
							<p class="quiet">{current.detail}</p>
						</div>
					</div>
					{#if covers(current)}
						{@render gapBody(current)}
					{:else}
						<p>
							<Button size="sm" variant="secondary" href={current.href}>Go to it</Button>
						</p>
					{/if}
					<div class="nav">
						<Button
							size="sm"
							variant="quiet"
							disabled={step === 0}
							onclick={() => (step = (step ?? 1) - 1)}
						>
							Back
						</Button>
						<Button size="sm" onclick={() => (step = (step ?? 0) + 1)}>
							{step === shown.length - 1 ? 'Done' : 'Next'}
						</Button>
					</div>
				{:else}
					<p class="calm done">
						<Icon name="check" size={24} />
						<strong>Nothing waiting</strong>
						<span>That was the last one. Anything you left stays in the list.</span>
					</p>
				{/if}
			</div>
		{:else}
			<div class="lanes" class:one={!!only}>
				{#each groups as g (g.when)}
					<section class="lane" class:none={g.rows.length === 0} aria-label={g.label}>
						<h3 class="gh">
							{g.label}
							<span class="gn">{g.rows.length}</span>
						</h3>
						{#if g.rows.length === 0}<p class="nothing">Nothing here.</p>{/if}
						<ul class="queue" aria-label={g.label}>
							{#each rowsOf(g) as q (rowId(q))}
								{#if covers(q)}
									<li class="gaprow" data-cover-row={q.key} class:openrow={openKey === rowId(q)}>
										<button
											type="button"
											class="qrow"
											aria-expanded={openKey === rowId(q)}
											onclick={() => (openKey = openKey === rowId(q) ? null : rowId(q))}
										>
											{@render rowBody(q, openKey === rowId(q))}
										</button>
										{#if openKey === rowId(q)}
											{@render gapBody(q)}
										{/if}
									</li>
								{:else}
									<li class:current={q === items[0]}>
										<a class="qrow" href={q.href}>
											{@render rowBody(q, false)}
										</a>
									</li>
								{/if}
							{/each}
						</ul>
						{#if g.rows.length > SHOWN && !open(g.when)}
							<div class="moreline">
								<Button size="sm" variant="quiet" onclick={() => showAll(g.when)}>
									Show {g.rows.length - SHOWN} more<span class="visually-hidden">
										under {g.label}
									</span>
								</Button>
							</div>
						{/if}
					</section>
				{/each}
			</div>
		{/if}
	{/if}
</Card>

<style>
	.calm {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-1) var(--s-3);
		margin: 0;
		padding: var(--s-4) var(--s-5);
		color: var(--ink2);
	}
	.calm :global(svg) {
		color: var(--ok);
	}
	.quiet {
		margin: 0;
		color: var(--ink2);
	}
	/* The count tiles: three raised buttons across the card that filter the list; the one in use
		is filled, with its words in the card colour. */
	.tiles {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: var(--s-2);
		padding: var(--s-3) var(--s-4);
		border-bottom: 1px solid var(--ln);
	}
	.tile {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 0;
		min-height: 56px;
		padding: var(--s-1) var(--s-2);
		border: 1px solid var(--ln2);
		border-radius: var(--r-md);
		background: var(--sf);
		box-shadow: 0 1px 0 var(--ln2);
		color: var(--ink);
		font: inherit;
		cursor: pointer;
		transition:
			background-color var(--dur-2) var(--press),
			border-color var(--dur-2) var(--press),
			transform var(--dur-1) var(--press);
	}
	.tile:not(.none):active {
		transform: translateY(1px);
		box-shadow: none;
	}
	.tile span {
		font-size: var(--t-sm);
		color: var(--ink2);
		font-weight: 600;
	}
	.tile strong {
		font-size: var(--t-lg, 1.125rem);
		font-variant-numeric: tabular-nums;
	}
	.tile.on {
		background: var(--acc);
		border-color: var(--acc);
		box-shadow: none;
	}
	.tile.on strong,
	.tile.on span {
		color: var(--sf);
	}
	.tile.none {
		color: var(--ink3);
		cursor: default;
		box-shadow: none;
		border-style: dashed;
		border-color: var(--ln);
	}
	@media (hover: hover) {
		.tile:not(.none):not(.on):hover {
			background: var(--sf2);
			border-color: var(--ink3);
		}
	}
	.tile:focus-visible {
		outline: 2px solid var(--ink);
		outline-offset: 2px;
	}
	.showing {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-2);
		margin: 0;
		padding: 0 var(--s-4);
		border-bottom: 1px solid var(--ln);
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	.gh {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		margin: 0;
		padding: var(--s-2) var(--s-4);
		font-size: var(--t-sm);
		font-weight: 700;
		letter-spacing: 0.02em;
		text-transform: uppercase;
		color: var(--ink2);
		background: var(--sf2);
	}
	.gn {
		font-variant-numeric: tabular-nums;
		color: var(--ink3);
	}
	.moreline {
		padding: 0 var(--s-2);
		border-top: 1px solid var(--ln);
	}
	/* Three lanes under the three count tiles from 1100px, one column of rows each, so every row
		edge lines up all the way down; stacked on a phone, where a lane with nothing in it is left
		out. A row is a single line on a phone (icon, title of two lines at most, kind word,
		chevron); from 640px the detail sits under the title. Rows in a lane share a height. With a
		tile picked the one lane spans the card and its rows run in columns. */
	.lanes {
		display: block;
	}
	.lane.none {
		display: none;
	}
	.nothing {
		display: none;
		margin: 0;
		padding: var(--s-3) var(--s-4);
		color: var(--ink3);
		font-size: var(--t-sm);
	}
	@media (min-width: 1100px) {
		/* The lane headers carry the counts here, so the strip would say each number twice. It stays
			on narrower screens, where it is the filter. */
		.tiles {
			display: none;
		}
		.lanes {
			display: grid;
			grid-template-columns: repeat(3, minmax(0, 1fr));
			align-items: start;
		}
		.lanes.one {
			grid-template-columns: minmax(0, 1fr);
		}
		.lane {
			min-width: 0;
			box-shadow: inset -1px 0 0 var(--ln);
		}
		.lane.none {
			display: block;
		}
		.nothing {
			display: block;
		}
	}
	.queue {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		grid-auto-rows: 1fr;
		margin: 0;
		padding: 0;
		list-style: none;
		overflow: hidden;
	}
	@media (min-width: 640px) {
		.lanes.one .queue {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}
	@media (min-width: 1100px) {
		.lanes.one .queue {
			grid-template-columns: repeat(3, minmax(0, 1fr));
		}
	}
	.queue > li {
		display: flex;
		flex-direction: column;
		min-width: 0;
		background: var(--sf);
		box-shadow:
			inset -1px 0 0 var(--ln),
			inset 0 -1px 0 var(--ln);
	}
	.queue > li.current .qrow {
		box-shadow: inset 4px 0 0 var(--sky);
	}
	.moreline {
		border-bottom: 1px solid var(--ln);
	}
	.qrow {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		width: 100%;
		flex: 1;
		min-height: 56px;
		padding: var(--s-2) var(--s-3) var(--s-2) var(--s-4);
		border: 0;
		background: none;
		color: inherit;
		font: inherit;
		text-align: left;
		text-decoration: none;
		cursor: pointer;
		transition: background-color var(--dur-1) var(--press);
	}
	.qrow:active {
		background: var(--sf2);
	}
	@media (hover: hover) {
		.qrow:hover {
			background: var(--sf2);
		}
	}
	.qrow:focus-visible {
		outline: 2px solid var(--ink);
		outline-offset: -2px;
	}
	.text {
		display: flex;
		flex-direction: column;
		gap: 2px;
		flex: 1;
		min-width: 0;
	}
	.title {
		font-weight: 600;
		line-height: 1.25;
		display: -webkit-box;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		overflow: hidden;
	}
	.meta {
		display: none;
		color: var(--ink2);
		font-size: var(--t-sm);
		line-height: 1.3;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		overflow: hidden;
	}
	@media (min-width: 640px) {
		.meta {
			display: -webkit-box;
		}
		.qrow {
			min-height: 72px;
		}
	}
	.chip {
		flex: none;
		display: flex;
	}
	.chev {
		flex: none;
		display: inline-flex;
		color: var(--ink3);
		transition: transform var(--dur-2) var(--press);
	}
	.chev.flip {
		transform: rotate(90deg);
	}
	.gapbody {
		display: flex;
		flex-direction: column;
		gap: var(--s-3);
		padding: var(--s-2) var(--s-4) var(--s-4);
		border-top: 1px dashed var(--ln);
	}
	.gapbody .more {
		margin: 0;
	}
	/* Catch up: one thing at a time. */
	.catch {
		display: flex;
		flex-direction: column;
		gap: var(--s-3);
		padding: var(--s-4);
	}
	.catch p {
		margin: 0;
	}
	.count {
		color: var(--ink2);
		font-size: var(--t-sm);
		font-weight: 600;
	}
	.one {
		display: flex;
		gap: var(--s-3);
		align-items: flex-start;
	}
	.what {
		display: flex;
		flex-direction: column;
		gap: var(--s-1);
		align-items: flex-start;
	}
	.what h3 {
		margin: 0;
		font-size: var(--t-lg, 1.125rem);
	}
	.nav {
		display: flex;
		justify-content: space-between;
		gap: var(--s-2);
	}
	.done {
		padding: var(--s-4) 0;
	}
	@media (prefers-reduced-motion: reduce) {
		.chev,
		.tile {
			transition: none;
		}
	}
</style>
