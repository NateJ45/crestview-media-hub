<script lang="ts">
	// Rota setup: the Sheet's Setup tab, read only: service times (before and after the swap), the
	// next swap date, who the coordinators are and any special services, as tables. The hub's own
	// switches are on the Switches tab (/admin/switches).
	import { Card, DataTable, EmptyState } from '#lib/components/ui/index.js';
	import type { Column } from '#lib/components/ui/index.js';
	import { splitCoordinators } from '#lib/coordinators.js';
	import ContentHeader from '#lib/components/content/ContentHeader.svelte';
	import { fmtDay } from '../format.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const coordinators = $derived(
		splitCoordinators(data.setup?.coordinators).map((name) => ({ name }))
	);

	type Svc = { name: string; before: string; after: string };
	type Special = { service: string; when: string; times: string };
	const svcCols: Column<Svc>[] = [
		{ key: 'name', label: 'Service' },
		{ key: 'before', label: 'Before the swap' },
		{ key: 'after', label: 'After the swap' }
	];
	const spCols: Column<Special>[] = [
		{ key: 'service', label: 'Service' },
		{ key: 'when', label: 'When' },
		{ key: 'times', label: 'Times' }
	];
	const whoCols: Column<{ name: string }>[] = [{ key: 'name', label: 'Name', type: 'person' }];
</script>

<ContentHeader status="Read only. Change these in the Setup tab of the Sheet." />

{#if !data.setup}
	<Card>
		<EmptyState title="No rota copy yet" icon="clock">
			It appears here after the first sync from the Sheet.
		</EmptyState>
	</Card>
{:else}
	<div class="dash">
		<Card
			tour="setup-services"
			class="s-6 m-12"
			sem="services"
			title="Services"
			level={3}
			pad="flush"
		>
			<DataTable
				sticky={false}
				columns={svcCols}
				rows={data.setup.services}
				rowKey={(s) => s.name}
				caption="Services"
			/>
		</Card>

		<Card tour="setup-swap" class="s-6 m-12" sem="swap-date" title="Next swap date" level={3}>
			{#if data.setup.swapDate}
				<p><strong>{fmtDay(data.setup.swapDate)}</strong></p>
				<p>Service times change from this Sunday.</p>
			{:else}
				<p>None set.</p>
			{/if}
		</Card>

		<Card
			class="s-6 m-12"
			sem="coordinators"
			tour="setup-coordinators"
			title="Coordinators"
			level={3}
			figure={coordinators.length}
		>
			<DataTable
				sticky={false}
				columns={whoCols}
				rows={coordinators}
				rowKey={(c) => c.name}
				caption="Coordinators"
			>
				{#snippet empty()}<p>None named in Setup.</p>{/snippet}
			</DataTable>
			<p>Only the people named here can change the Schedule from the hub.</p>
		</Card>

		<Card
			class="s-6 m-12"
			sem="specials"
			tour="setup-specials"
			title="Special services"
			level={3}
			figure={data.setup.specials.length}
			pad="flush"
		>
			<DataTable
				sticky={false}
				columns={spCols}
				rows={data.setup.specials}
				rowKey={(s) => `${s.service}${s.when}${s.times}`}
				caption="Special services"
			>
				{#snippet empty()}
					<EmptyState title="None listed" icon="calendar">
						Christmas Eve, Easter and the like go in the Setup tab.
					</EmptyState>
				{/snippet}
			</DataTable>
		</Card>
	</div>
{/if}
