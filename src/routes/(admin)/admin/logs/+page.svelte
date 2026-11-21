<script lang="ts">
	import type { LogKind } from '#lib/rota-types.js';
	import { rise } from '#lib/motion.js';
	import { Card, EmptyState, SectionHeader } from '#lib/components/ui/index.js';
	import AdminHeader from '../AdminHeader.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	// The contract's fields for each log, in reading order, with plain labels.
	const LOGS: { kind: LogKind; title: string; fields: [string, string][] }[] = [
		{
			kind: 'problems',
			title: 'Problem reports',
			fields: [
				['submitted', 'Sent'],
				['day', 'Sunday'],
				['service', 'Service'],
				['what', 'What happened'],
				['livestream', 'Livestream affected'],
				['name', 'From']
			]
		},
		{
			kind: 'joins',
			title: 'Join requests',
			fields: [
				['submitted', 'Sent'],
				['name', 'Name'],
				['rota', 'Rota name'],
				['services', 'Services'],
				['note', 'Note']
			]
		},
		{
			kind: 'swaps',
			title: 'Swaps',
			fields: [
				['submitted', 'Sent'],
				['name', 'Who'],
				['date', 'Sunday'],
				['freed', 'Jobs freed'],
				['note', 'Note']
			]
		},
		{
			kind: 'changes',
			title: 'Schedule changes',
			fields: [
				['when', 'When'],
				['date', 'Sunday'],
				['job', 'Job'],
				['was', 'Was'],
				['now', 'Now'],
				['by', 'By']
			]
		}
	];
	let open = $state<LogKind>('problems');
	const current = $derived(LOGS.find((l) => l.kind === open)!);
	const rows = $derived(data.logs[open] ?? []);
	const total = $derived(LOGS.reduce((n, l) => n + (data.logs[l.kind]?.length ?? 0), 0));
</script>

<AdminHeader>
	{#snippet meta()}
		<span class="adm-meta">
			{total} entries across the four logs, newest first, the last 50 of each.
		</span>
	{/snippet}
</AdminHeader>

<div class="adm-toolbar">
	<div class="adm-toggle" role="group" aria-label="Which log">
		{#each LOGS as l (l.kind)}
			<button type="button" aria-pressed={open === l.kind} onclick={() => (open = l.kind)}>
				{l.title} ({data.logs[l.kind]?.length ?? 0})
			</button>
		{/each}
	</div>
</div>

<Card pad="flush" label={current.title}>
	<div class="head">
		<SectionHeader title={current.title} count={rows.length} id="log-title" />
	</div>
	{#key open}
		{#if rows.length === 0}
			<div class="empty" in:rise>
				<EmptyState title="Nothing here yet" icon="list">
					New entries show up here as soon as the Sheet has them.
				</EmptyState>
			</div>
		{:else}
			<ul class="entries" aria-labelledby="log-title" in:rise>
				{#each rows as r, i (i)}
					{@const [stampKey] = current.fields[0]}
					<li>
						<p class="when">{r[stampKey] || 'No date'}</p>
						<dl>
							{#each current.fields.slice(1) as [k, label] (k)}
								{#if r[k]}<div class:wide={k === 'what' || k === 'note'}>
										<dt>{label}</dt>
										<dd>{r[k]}</dd>
									</div>{/if}
							{/each}
						</dl>
					</li>
				{/each}
			</ul>
		{/if}
	{/key}
</Card>

<style>
	.head {
		padding: var(--s-5) var(--s-5) var(--s-3);
	}
	.empty {
		padding: 0 var(--s-5) var(--s-5);
	}
	.entries {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.entries li {
		display: grid;
		gap: var(--s-2) var(--s-5);
		padding: var(--s-4) var(--s-5);
		border-top: 1px solid var(--ln);
	}
	@media (min-width: 1024px) {
		.entries li {
			grid-template-columns: 11rem minmax(0, 1fr);
		}
	}
	@media (hover: hover) {
		.entries li:hover {
			background: color-mix(in srgb, var(--sf2) 50%, var(--sf));
		}
	}
	.when {
		color: var(--ink3);
		font-size: var(--t-sm);
		font-weight: 600;
		font-variant-numeric: tabular-nums;
	}
	dl {
		margin: 0;
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 13rem), 1fr));
		gap: var(--s-2) var(--s-5);
	}
	dl .wide {
		grid-column: 1 / -1;
	}
	dt {
		color: var(--ink3);
		font-size: var(--t-sm);
		font-weight: 600;
	}
	dd {
		margin: 0;
		overflow-wrap: anywhere;
	}
</style>
