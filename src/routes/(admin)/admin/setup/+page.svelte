<script lang="ts">
	import { Badge, Card, EmptyState, ListRow, SectionHeader } from '#lib/components/ui/index.js';
	import AdminHeader from '../AdminHeader.svelte';
	import { dateParts, fmtDay } from '../format.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const coordinators = $derived(
		(data.setup?.coordinators ?? '')
			.split(/[,;\n]+/)
			.map((s) => s.trim())
			.filter(Boolean)
	);
</script>

<AdminHeader syncedAt={data.syncedAt}>
	{#snippet meta()}
		<span class="adm-meta">Read only. Change these in the Setup tab of the Sheet.</span>
	{/snippet}
</AdminHeader>

{#if !data.setup}
	<Card>
		<EmptyState title="No rota copy yet" icon="clock">
			It appears here after the first sync from the Sheet.
		</EmptyState>
	</Card>
{:else}
	<div class="grid-2">
		<Card pad="flush" label="Services">
			<div class="head"><SectionHeader title="Services" level={3} id="svc" /></div>
			<ul class="ui-list" aria-labelledby="svc">
				{#each data.setup.services as s (s.name)}
					<ListRow title={s.name} meta="Before the swap {s.before}, after it {s.after}" />
				{/each}
			</ul>
		</Card>

		<Card>
			<SectionHeader title="Next swap date" level={3} />
			{#if data.setup.swapDate}
				{@const d = dateParts(data.setup.swapDate)}
				<div class="swap">
					<span class="adm-date" aria-hidden="true">
						<small>{d.month}</small><strong>{d.day}</strong>
					</span>
					<p>
						<strong>{fmtDay(data.setup.swapDate)}</strong><br /><span class="adm-meta">
							Service times change from this Sunday.
						</span>
					</p>
				</div>
			{:else}
				<p class="adm-muted">None set.</p>
			{/if}
		</Card>

		<Card>
			<SectionHeader title="Coordinators" level={3} count={coordinators.length} />
			{#if coordinators.length}
				<ul class="adm-tags names">
					{#each coordinators as c (c)}<li><Badge tone="info">{c}</Badge></li>{/each}
				</ul>
			{:else}
				<p>None named in Setup.</p>
			{/if}
			<p class="adm-muted small">
				Only the people named here can change the Schedule from the hub.
			</p>
		</Card>

		<Card pad="flush" label="Special services">
			<div class="head">
				<SectionHeader
					title="Special services"
					level={3}
					count={data.setup.specials.length}
					id="sp"
				/>
			</div>
			{#if data.setup.specials.length === 0}
				<div class="empty">
					<EmptyState title="None listed" icon="calendar">
						Christmas Eve, Easter and the like go in the Setup tab.
					</EmptyState>
				</div>
			{:else}
				<ul class="ui-list" aria-labelledby="sp">
					{#each data.setup.specials as sp, i (i)}
						<ListRow title={sp.service} meta="{sp.when}, {sp.times}" />
					{/each}
				</ul>
			{/if}
		</Card>
	</div>
{/if}

<style>
	.head {
		padding: var(--s-5) var(--s-5) var(--s-2);
	}
	.empty {
		padding: 0 var(--s-5) var(--s-5);
	}
	.swap {
		display: flex;
		align-items: center;
		gap: var(--s-4);
		margin-top: var(--s-3);
	}
	.names {
		margin: var(--s-3) 0;
	}
	.small {
		font-size: var(--t-base);
	}
</style>
