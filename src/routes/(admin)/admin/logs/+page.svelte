<script lang="ts">
	import type { LogKind } from '#lib/rota-types.js';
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
</script>

<div class="page-wrap">
	<div class="tabs" role="group" aria-label="Which log">
		{#each LOGS as l (l.kind)}
			<button
				type="button"
				class="adm-btn tap"
				class:on={open === l.kind}
				aria-pressed={open === l.kind}
				onclick={() => (open = l.kind)}
			>
				{l.title} ({data.logs[l.kind]?.length ?? 0})
			</button>
		{/each}
	</div>
	<section class="adm-card" aria-labelledby="log-title">
		<h2 id="log-title">{current.title}</h2>
		<p class="adm-muted">Newest first, the last 50.</p>
		{#if rows.length === 0}
			<p>Nothing here yet.</p>
		{:else}
			<ul class="entries">
				{#each rows as r, i (i)}
					<li>
						<dl>
							{#each current.fields as [k, label] (k)}
								{#if r[k]}<div>
										<dt>{label}</dt>
										<dd>{r[k]}</dd>
									</div>{/if}
							{/each}
						</dl>
					</li>
				{/each}
			</ul>
		{/if}
	</section>
</div>

<style>
	.tabs {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
		margin-bottom: 18px;
	}
	.tabs .on {
		background: var(--accbg);
		border-color: var(--acc);
	}
	.entries {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: 12px;
	}
	@media (min-width: 1024px) {
		.entries {
			grid-template-columns: repeat(auto-fill, minmax(24rem, 1fr));
			gap: 16px;
		}
	}
	.entries li {
		border: 2px solid var(--ln);
		border-radius: 14px;
		padding: 12px 14px;
		min-width: 0;
	}
	dl {
		margin: 0;
		display: flex;
		flex-direction: column;
		gap: 4px;
	}
	dl div {
		display: flex;
		flex-wrap: wrap;
		gap: 0 10px;
	}
	dt {
		color: var(--ink3);
		min-width: 8rem;
	}
	dd {
		margin: 0;
		overflow-wrap: anywhere;
		min-width: 0;
	}
</style>
