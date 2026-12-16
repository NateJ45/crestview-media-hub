<script lang="ts">
	// The coordinator's view of what happened: the runs on the left, and for the one picked the
	// planned order against the real times, the show report and the faults logged during it.
	// On a phone it is a list, then one run at a time (`?run=` opens one; "All runs" goes back).
	// A run leads with four figures (reached, how long, who called, how it ended). In the
	// timeline an item that never went on says so once, in muted ink: "Skipped" when the call
	// jumped past it, "Not reached" when the service ended first, "Not yet" while it is live.
	// docs/DESIGN.md "Live Sunday".
	import { serviceName } from '#lib/catalog.js';
	import Button from '../ui/Button.svelte';
	import Card from '../ui/Card.svelte';
	import EmptyState from '../ui/EmptyState.svelte';
	import ListRow from '../ui/ListRow.svelte';
	import Table from '../ui/Table.svelte';
	import KpiStrip from '../ui/KpiStrip.svelte';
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

	const short = (iso: string) =>
		new Intl.DateTimeFormat('en-US', {
			timeZone: CHURCH_TZ,
			hour: 'numeric',
			minute: '2-digit'
		}).format(new Date(iso));

	const ENDED = {
		last: { value: 'Last item', hint: 'Go on the last item ended it' },
		ended: { value: 'By hand', hint: '' },
		stale: { value: 'By itself', hint: 'At pack-down time, nobody pressed End' }
	};
	const figures = $derived.by(() => {
		if (!summary || !people) return [];
		const end = summary.endReason ? ENDED[summary.endReason] : null;
		const over = people.takeovers.length
			? `Taken over ${plural(people.takeovers.length, 'time')}: ${people.takeovers.join(', ')}`
			: `Started ${short(summary.startedAt)}`;
		return [
			{
				label: 'Items reached',
				value: `${summary.reached} of ${summary.planned}`,
				hint:
					summary.reached === summary.planned ? 'Every item went on' : 'The rest are marked below'
			},
			{
				label: summary.endReason ? 'From Start to End' : 'So far',
				value: `${summary.minutes} min`,
				hint: summary.endedAt
					? `${short(summary.startedAt)} to ${short(summary.endedAt)}`
					: `Started ${short(summary.startedAt)}`
			},
			{ label: 'Called by', value: people.started, hint: over },
			end
				? {
						label: 'How it ended',
						value: end.value,
						hint: summary.endReason === 'ended' ? `${people.ended} pressed End` : end.hint
					}
				: { label: 'How it ended', value: 'Still running', hint: 'Being called now' }
		];
	});
	/** The last planned item that went on: what comes after it was not skipped, only not reached. */
	const lastOn = $derived(
		Math.max(0, ...(summary?.rows ?? []).filter((r) => r.visits).map((r) => r.n))
	);
	const missed = (n: number) =>
		n < lastOn ? 'Skipped' : summary?.endReason ? 'Not reached' : 'Not yet';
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
			On a service day, open the service page or the order and press "Call the service".
		</EmptyState>
	</Card>
{:else}
	<div class="dash" data-tour="live-runs">
		<div class="s-4 m-4 col runs" class:hide={opened}>
			<Card title="Runs" figure={runs.length} pad="flush">
				<ul class="ui-list">
					{#each runs as r (r.id)}
						<ListRow
							title="{serviceName(r.service)}, {longDate(r.date)}"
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
				<KpiStrip label="{serviceName(summary.service)} run at a glance" items={figures} />
				<Card title="{serviceName(summary.service)} timeline" pad="flush">
					<Table caption="Planned order against actual times" captionHidden>
						<thead>
							<tr>
								<th scope="col">Item, as planned</th>
								<th scope="col">Went on</th>
								<th scope="col">Time on it</th>
								<th scope="col" class="wide num">Order it ran in</th>
							</tr>
						</thead>
						<tbody>
							{#each summary.rows as r (r.n)}
								{@const asRun =
									r.ranAs === null
										? ''
										: `${r.ranAs}${r.visits > 1 ? `, on ${plural(r.visits, 'time')}` : ''}`}
								<tr class:missed={!r.visits}>
									<th scope="row">
										{r.n}. {r.title}
										{#if asRun && String(r.ranAs) !== String(r.n)}
											<span class="sub">Ran {asRun} in order</span>
										{/if}
									</th>
									<td><span class="when">{r.firstAt ? clock(r.firstAt) : missed(r.n)}</span></td>
									<td>{r.visits ? readoutTime(r.seconds) : ''}</td>
									<td class="wide num">{asRun}</td>
								</tr>
							{/each}
						</tbody>
					</Table>
				</Card>
				<div class="pair">
					<Card title="Show report">
						{#if boxes.some(([, text]) => text)}
							{#each boxes as [label, text] (label)}
								{#if text}
									<h3>{label}</h3>
									<p class="text">{text}</p>
								{/if}
							{/each}
						{:else}
							<EmptyState
								variant="line"
								title={summary.endReason
									? 'Nothing written for this one.'
									: 'The caller is asked for it when the service ends.'}
							/>
						{/if}
					</Card>
					<Card
						title="Faults during the service"
						figure={summary.faults.length || undefined}
						pad={summary.faults.length ? 'flush' : undefined}
					>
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
							<EmptyState variant="line" title="None logged." />
						{/if}
					</Card>
				</div>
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
	/* The report and the faults sit side by side once the column is wide enough for two. */
	.pair {
		display: grid;
		gap: var(--gutter);
	}
	@media (min-width: 1024px) {
		.pair {
			grid-template-columns: 1fr 1fr;
			align-items: start;
		}
	}
	/* An item that never went on: said once, in muted ink, at regular weight. */
	.missed :is(th, td) {
		color: var(--ink3);
		font-weight: var(--w-regular);
	}
	.num {
		text-align: end;
	}
	.when {
		white-space: nowrap;
	}
	.text {
		white-space: pre-wrap;
		overflow-wrap: anywhere;
	}
</style>
