<script lang="ts">
	// The coordinator's view of what happened: the runs on the left, and for the one picked the
	// planned order against the real times, the show report and the faults logged during it.
	// On a phone it is a list, then one run at a time (`?run=` opens one; "All runs" goes back).
	// docs/DESIGN.md "Live Sunday".
	import Button from '../ui/Button.svelte';
	import Card from '../ui/Card.svelte';
	import EmptyState from '../ui/EmptyState.svelte';
	import ListRow from '../ui/ListRow.svelte';
	import Table from '../ui/Table.svelte';
	import Icon from '../Icon.svelte';
	import { CHURCH_TZ } from '#lib/service-status.js';
	import { readoutTime } from '#lib/console.js';
	import { plural } from '#lib/format.js';
	import { longDate } from '#lib/team.js';
	import type { RunSummary } from '#lib/server/live-summary.js';
	import type { ServiceName } from '#lib/team.js';

	let {
		runs,
		summary,
		people,
		opened = false
	}: {
		runs: { id: string; date: string; service: ServiceName; state: string; reported: boolean }[];
		summary: RunSummary | null;
		/** First names: who started, who ended, who took over. */
		people: { started: string; ended: string; takeovers: string[] } | null;
		/** The address names a run (`?run=`): a phone shows that run, not the list. */
		opened?: boolean;
	} = $props();

	const clock = (iso: string) =>
		new Intl.DateTimeFormat('en-US', {
			timeZone: CHURCH_TZ,
			hour: 'numeric',
			minute: '2-digit',
			second: '2-digit'
		}).format(new Date(iso));

	const ENDED = {
		last: 'ended on the last item',
		ended: 'ended by',
		stale: 'ended by itself at pack-down time'
	};
	const how = $derived.by(() => {
		if (!summary) return '';
		if (!summary.endReason) return 'still running';
		const words = ENDED[summary.endReason];
		return summary.endReason === 'ended' ? `${words} ${people?.ended ?? ''}` : words;
	});
	const boxes = $derived(
		summary?.report
			? [
					['What went well', summary.report.good],
					['What did not', summary.report.bad],
					['Anything to fix', summary.report.fix]
				]
			: []
	);
</script>

{#if !runs.length}
	<Card pad="lg" label="No runs">
		<EmptyState title="No service has been called yet" icon="clock">
			On a service day, open This Sunday or the order and press "Call the service".
		</EmptyState>
	</Card>
{:else}
	<div class="dash" data-tour="live-runs">
		<div class="s-4 m-4 col runs" class:hide={opened}>
			<Card title="Runs" figure={runs.length} pad="flush">
				<ul class="ui-list">
					{#each runs as r (r.id)}
						<ListRow
							title="{r.service}, {longDate(r.date)}"
							meta={r.state === 'live'
								? 'Being called now'
								: r.reported
									? 'Report written'
									: 'No report yet'}
							href="/admin/live?run={r.id}"
							current={summary?.id === r.id}
						/>
					{/each}
				</ul>
			</Card>
		</div>
		{#if summary && people}
			<div class="s-8 m-8 col" class:hide={!opened}>
				<p class="back">
					<Button variant="quiet" size="sm" icon="arrow-left" href="/admin/live">All runs</Button>
				</p>
				<Card
					title="{summary.service} timeline"
					figure="{summary.reached} of {summary.planned} items, {summary.minutes} min"
					pad="flush"
				>
					<p class="pad">
						<Icon name="user" size={16} stroke={2.4} />
						Called by {people.started}, started {clock(summary.startedAt)}, {how}.
						{#if people.takeovers.length}
							Taken over {plural(people.takeovers.length, 'time')}: {people.takeovers.join(', ')}.
						{/if}
					</p>
					<Table caption="Planned order against actual times" captionHidden>
						<thead>
							<tr>
								<th scope="col">Item, as planned</th>
								<th scope="col">Went on</th>
								<th scope="col">Time on it</th>
								<th scope="col" class="wide">As run</th>
							</tr>
						</thead>
						<tbody>
							{#each summary.rows as r (r.n)}
								{@const asRun =
									r.ranAs === null
										? 'Skipped'
										: `${r.ranAs}${r.visits > 1 ? `, on ${plural(r.visits, 'time')}` : ''}`}
								<tr>
									<th scope="row">
										{r.n}. {r.title}
										<span class="sub">As run: {asRun}</span>
									</th>
									<td><span class="when">{r.firstAt ? clock(r.firstAt) : 'Not reached'}</span></td>
									<td>{r.visits ? readoutTime(r.seconds) : '-'}</td>
									<td class="wide">{asRun}</td>
								</tr>
							{/each}
						</tbody>
					</Table>
				</Card>
				<Card title="Show report">
					{#if boxes.some(([, text]) => text)}
						{#each boxes as [label, text] (label)}
							{#if text}
								<h3>{label}</h3>
								<p class="text">{text}</p>
							{/if}
						{/each}
					{:else}
						<p>Nothing written for this one.</p>
					{/if}
				</Card>
				<Card title="Faults during the service" figure={summary.faults.length} pad="flush">
					{#if summary.faults.length}
						<ul class="ui-list">
							{#each summary.faults as f (f.id)}
								<ListRow
									title={f.what}
									meta="{f.itemTitle ? `During ${f.itemTitle}` : 'During the service'}{f.stopping
										? ' · Was stopping them'
										: ''}{f.fixed ? ' · Fixed' : ''}"
									href="/admin/faults"
								/>
							{/each}
						</ul>
					{:else}
						<p class="pad">None logged.</p>
					{/if}
				</Card>
			</div>
		{/if}
	</div>
{/if}

<style>
	/* A phone shows the list or one run, never both (the columns sit side by side from 640px). */
	@media (max-width: 639.98px) {
		.col.hide {
			display: none;
		}
	}
	@media (min-width: 640px) {
		.back {
			display: none;
		}
		.runs {
			align-self: start;
			position: sticky;
			top: var(--gutter);
		}
	}
	.back {
		margin: 0;
	}
	/* The "As run" column is a line under the item on a phone, a column from 640px. */
	.sub {
		display: block;
		font-size: var(--t-xs);
		font-weight: var(--w-regular);
		color: var(--ink2);
	}
	@media (max-width: 639.98px) {
		.wide {
			display: none;
		}
	}
	@media (min-width: 640px) {
		.sub {
			display: none;
		}
	}
	.col {
		display: flex;
		flex-direction: column;
		gap: var(--gutter);
	}
	h3 {
		margin: var(--s-3) 0 var(--s-1);
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	h3:first-child {
		margin-top: 0;
	}
	p {
		margin: 0;
	}
	.pad {
		padding: var(--s-3) var(--s-5);
		color: var(--ink2);
	}
	.pad :global(svg) {
		vertical-align: -3px;
	}
	.when {
		white-space: nowrap;
	}
	.text {
		white-space: pre-wrap;
		overflow-wrap: anywhere;
	}
</style>
