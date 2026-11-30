<script lang="ts">
	// The overview's first card: what is waiting on a coordinator, grouped by when (today, this
	// Sunday, later), each row a kind chip and one link to the place that settles it. A gap row
	// opens its cover list right here (GapCover: who could cover and why, Ask or Put in), so the
	// fix is one tap from the queue. The three count tiles at the top filter the list. "Catch up"
	// walks the queue one thing at a time and ends on a calm "Nothing waiting". Nothing waiting
	// at all is a calm "All clear".
	import { QUEUE_WHEN, type QueueItem, type QueueWhen } from '#lib/admin-queue.js';
	import type { WeekGroup } from '#lib/server/admin-data.js';
	import { Badge, Button, Card, IconTile, ListRow } from '#lib/components/ui/index.js';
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
	const groups = $derived(
		QUEUE_WHEN.map((g) => ({ ...g, rows: shown.filter((i) => i.when === g.when) })).filter(
			(g) => g.rows.length > 0
		)
	);
	const current = $derived(step !== null && step < shown.length ? shown[step] : null);
	const gapsFor = (date?: string) => weeks.find((w) => w.date === date)?.slots ?? [];
	const rowId = (i: QueueItem) => `${i.key}:${i.date ?? ''}`;
	const toggleFilter = (w: QueueWhen) => {
		only = only === w ? null : w;
		step = null;
	};
</script>

{#snippet kindChip(q: QueueItem)}
	<Badge tone={q.when === 'today' ? 'warn' : 'neutral'}>{q.kind}</Badge>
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
					{#if current.key === 'open'}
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
			{#each groups as g (g.when)}
				<h3 class="gh">{g.label}</h3>
				<ul class="ui-list queue" aria-labelledby="queue">
					{#each g.rows as q (rowId(q))}
						{#if q.key === 'open'}
							<li class="gaprow" class:openrow={openKey === rowId(q)}>
								<button
									type="button"
									class="rowbtn"
									aria-expanded={openKey === rowId(q)}
									onclick={() => (openKey = openKey === rowId(q) ? null : rowId(q))}
								>
									<IconTile sem="need-open" />
									<span class="text">
										<span class="title">{q.title}</span>
										<span class="meta">{q.detail}</span>
										<span class="chips">{@render kindChip(q)}</span>
									</span>
									<span class="chev" class:flip={openKey === rowId(q)} aria-hidden="true">
										<Icon name="chevron" size={20} />
									</span>
								</button>
								{#if openKey === rowId(q)}
									{@render gapBody(q)}
								{/if}
							</li>
						{:else}
							<ListRow title={q.title} meta={q.detail} href={q.href} current={q === items[0]}>
								{#snippet leading()}
									<IconTile sem="need-{q.key}" />
								{/snippet}
								{#snippet status()}
									{@render kindChip(q)}
								{/snippet}
							</ListRow>
						{/if}
					{/each}
				</ul>
			{/each}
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
	/* The count tiles: three buttons that filter, then Catch up at the end. */
	.tiles {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: var(--s-2);
		padding: var(--s-3) var(--s-4);
		border-bottom: 1px solid var(--ln);
	}
	@media (min-width: 640px) {
		.tiles {
			grid-template-columns: repeat(3, minmax(0, 12rem));
		}
	}
	.tile {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 0;
		min-height: 56px;
		padding: var(--s-1) var(--s-2);
		border: 1px solid var(--ln);
		border-radius: var(--r-md);
		background: var(--sf);
		color: var(--ink);
		font: inherit;
		cursor: pointer;
		transition:
			background-color var(--dur-2) var(--press),
			border-color var(--dur-2) var(--press);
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
		background: var(--warnbg);
		border-color: var(--warn);
	}
	.tile.none {
		color: var(--ink3);
		cursor: default;
	}
	@media (hover: hover) {
		.tile:not(.none):hover {
			background: var(--sf2);
		}
	}
	.tile:focus-visible {
		outline: 2px solid var(--ink);
		outline-offset: 2px;
	}
	.gh {
		margin: 0;
		padding: var(--s-3) var(--s-4) var(--s-1);
		font-size: var(--t-sm);
		font-weight: 700;
		letter-spacing: 0.02em;
		text-transform: uppercase;
		color: var(--ink2);
		background: var(--sf2);
	}
	/* Rows fill the card: as many across as fit, every row the same height, and the last row's
		rows stretch to take the spare width (no empty cell). One per row on a phone. A title wraps to
		two lines at most. Hairlines are the 1px gap showing the rail colour. */
	.queue {
		flex-direction: row;
		flex-wrap: wrap;
		gap: 1px;
		background: var(--ln);
	}
	.queue > :global(li) {
		flex: 1 1 22rem;
		display: flex;
		min-width: 0;
		background: var(--sf);
		border-top: 0;
	}
	.queue > :global(li > .row) {
		flex: 1;
	}
	.queue :global(.title) {
		display: -webkit-box;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		overflow: hidden;
	}
	/* A gap row: a button that opens the cover list under it, across the whole row. */
	.queue > .gaprow {
		flex-direction: column;
	}
	.queue > .gaprow.openrow {
		flex-basis: 100%;
	}
	.rowbtn {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		width: 100%;
		min-height: 56px;
		padding: var(--s-3) var(--s-4);
		border: 0;
		background: none;
		color: inherit;
		font: inherit;
		text-align: left;
		cursor: pointer;
	}
	@media (hover: hover) {
		.rowbtn:hover {
			background: var(--sf2);
		}
	}
	.rowbtn:focus-visible {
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
	}
	.meta {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.chips {
		display: flex;
		margin-top: 2px;
	}
	.chev {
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
