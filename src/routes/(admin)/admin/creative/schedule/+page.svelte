<script lang="ts">
	// The Creative desk's Schedule (docs/DESIGN.md "Creative leaders' desk"): the AV Schedule's own
	// page with `desk` creative (Photo and Video only, an empty one is open with a cover list), then
	// one list of what is coming: each Sunday's Photo and Video, the shoots and the Creative events.
	import type { ComponentProps } from 'svelte';
	import Schedule from '../../schedule/+page.svelte';
	import { Card, EmptyState, ListRow } from '#lib/components/ui/index.js';
	import { fmtDay } from '../../format.js';
	import type { PageProps } from './$types';

	let { data, form, params }: PageProps = $props();
	type ScheduleProps = ComponentProps<typeof Schedule>;
	const SEM = { sunday: 'schedule', shoot: 'shoots', event: 'events' } as const;
</script>

<Schedule
	data={data as unknown as ScheduleProps['data']}
	form={form as unknown as ScheduleProps['form']}
	{params}
/>

<Card title="Coming up" figure={String(data.calendar.length)} pad="flush">
	{#if data.calendar.length}
		<ul class="ui-list">
			{#each data.calendar as item (item.id)}
				<ListRow
					href={item.href}
					title={item.title}
					facts={[fmtDay(item.date), item.detail]}
					metaLines={2}
					sem={SEM[item.kind]}
				/>
			{/each}
		</ul>
	{:else}
		<EmptyState title="Nothing in the next eight weeks" icon="calendar">
			Sundays with Photo or Video, shoots and Creative events show here.
		</EmptyState>
	{/if}
</Card>
