<script lang="ts">
	import { SLOT_KEYS } from '#lib/rota-types.js';
	import { SLOT_INFO, shown } from '#lib/admin-info.js';
	import { Badge, Card, EmptyState } from '#lib/components/ui/index.js';
	import AdminHeader from '../AdminHeader.svelte';
	import { fmtDay } from '../format.js';
	import type { PageProps } from './$types';

	type Tone = 'sound' | 'pp' | 'stream' | 'cam';

	let { data }: PageProps = $props();

	const gaps = $derived(
		data.draft.reduce((n, s) => n + SLOT_KEYS.filter((k) => s.slots[k] === '').length, 0)
	);
</script>

<AdminHeader>
	{#snippet meta()}
		<Badge tone="info">Read only</Badge>
		{#if data.draft.length}
			<span class="adm-meta">
				{data.draft.length} Sundays, {gaps}
				{gaps === 1 ? 'job' : 'jobs'} still needed
			</span>
		{/if}
	{/snippet}
</AdminHeader>

{#if data.draft.length === 0}
	<Card>
		<EmptyState title="The Draft Rota tab is empty" icon="slides">
			Run the draft from the Sheet to fill it. Nothing here goes on the Schedule until it is applied
			in the Sheet.
		</EmptyState>
	</Card>
{:else}
	<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
	<div class="adm-scroll box" tabindex="0" aria-label="Draft rota, scrolls sideways">
		<table class="adm-table draft">
			<caption class="visually-hidden">Draft rota</caption>
			<thead>
				<tr>
					<th scope="col" class="pin">Sunday</th>
					{#each SLOT_KEYS as k (k)}
						<th scope="col">
							<span class="colhead">
								<Badge tone={SLOT_INFO[k].service === 'Traditional' ? 'svcT' : 'svcC'}>
									{SLOT_INFO[k].service}
								</Badge>
								<Badge tone={SLOT_INFO[k].tone as Tone} dot>{SLOT_INFO[k].job}</Badge>
							</span>
						</th>
					{/each}
					<th scope="col">Standby</th>
					<th scope="col">Learning</th>
					<th scope="col">Away</th>
				</tr>
			</thead>
			<tbody>
				{#each data.draft as s (s.id)}
					<tr>
						<th scope="row" class="pin when">{fmtDay(s.date)}</th>
						{#each SLOT_KEYS as k (k)}
							<td>
								<span class="cell-label">{SLOT_INFO[k].service} {SLOT_INFO[k].job}</span>
								{#if s.slots[k] === ''}<Badge tone="warn">Needed</Badge>{:else}{shown(
										s.slots[k]
									)}{/if}
							</td>
						{/each}
						<td><span class="cell-label">Standby</span>{s.standby}</td>
						<td><span class="cell-label">Learning</span>{s.learning}</td>
						<td><span class="cell-label">Away</span>{s.away.join(', ')}</td>
					</tr>
				{/each}
			</tbody>
		</table>
	</div>
{/if}

<style>
	.box {
		background: var(--sf);
		box-shadow: var(--e-1);
	}
	.colhead {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: var(--s-1);
	}
	.when {
		white-space: nowrap;
		font-weight: 700;
	}
	.draft td {
		min-width: 8rem;
	}
	.cell-label {
		display: none;
	}
	@media (min-width: 1280px) {
		.box {
			max-height: calc(100dvh - 15rem);
		}
	}
	/* Below 1024px: each Sunday is a card of label and name rows. */
	@media (max-width: 1023px) {
		.box {
			overflow: visible;
			background: transparent;
			box-shadow: none;
		}
		.draft,
		.draft tbody,
		.draft tr,
		.draft th,
		.draft td {
			display: block;
			position: static;
			min-width: 0;
			box-shadow: none;
		}
		.draft thead {
			display: none;
		}
		.draft tr {
			background: var(--sf);
			border-radius: var(--r-lg);
			box-shadow: var(--e-1);
			padding: var(--s-3) var(--s-4);
			margin-bottom: var(--s-3);
		}
		.draft th,
		.draft td {
			border-top: 0;
			background: transparent;
			padding: var(--s-2) 0;
		}
		.draft td {
			display: flex;
			justify-content: space-between;
			gap: var(--s-3);
			border-top: 1px solid var(--ln);
		}
		.draft td:empty,
		.draft td:has(.cell-label:last-child) {
			display: none;
		}
		.when {
			font-size: var(--t-md);
		}
		.cell-label {
			display: inline;
			color: var(--ink2);
			font-size: var(--t-sm);
			font-weight: 600;
		}
	}
</style>
