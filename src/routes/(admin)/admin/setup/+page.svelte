<script lang="ts">
	// The Sheet's Setup tab, read only: service times (before and after the swap), the next
	// swap date, who the coordinators are and any special services, as tables.
	import { Button, Card, DataTable, EmptyState, SetupSteps } from '#lib/components/ui/index.js';
	import type { Column } from '#lib/components/ui/index.js';
	import { splitCoordinators } from '#lib/coordinators.js';
	import ContentHeader from '#lib/components/content/ContentHeader.svelte';
	import PushAdminCard from '#lib/components/pwa/PushAdminCard.svelte';
	import SearchSetup from '#lib/components/search/SearchSetup.svelte';
	import { fmtAgo, fmtDay } from '../format.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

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

<div class="dash" data-tour="setup-more">
	{#each data.cards as c (c.id)}
		<SetupSteps
			class={data.cards.length >= 3
				? 's-4 m-12'
				: data.cards.length === 2
					? 's-6 m-12'
					: 's-12 m-12'}
			id={c.id}
			title={c.title}
			lede={c.lede}
			steps={c.steps}
			dismissAction="/admin/setup?/setupAway"
		/>
	{/each}
	<SearchSetup
		units={data.search.units}
		built={data.search.builtAt ? fmtAgo(data.search.builtAt, Date.now()).toLowerCase() : ''}
		ai={data.search.ai}
		canReindex={data.search.canReindex}
		canSwitch={data.search.canSwitch}
		message={form?.message ?? null}
	/>
	<PushAdminCard class="s-12 m-12" push={data.push} />
	{#if data.arrivals}
		<Card class="s-12 m-12" sem="confirm" title="Booth check-in code" pad="lg">
			<p>
				A code to print and put up in the booth. Scanning it opens the I'm here page; the person
				still signs in and taps the button.
			</p>
			<Button variant="secondary" icon="print" href="/admin/setup/booth-code">
				Open the printable code
			</Button>
		</Card>
	{/if}
</div>
