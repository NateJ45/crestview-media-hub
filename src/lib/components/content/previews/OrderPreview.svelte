<script lang="ts">
	// The usual order as the team reads it: the service page's own list (OrderList), with the first
	// job's cue under its items. Built from the rows being edited; a row with no title yet or an
	// archived row is left out, as readers never see it.
	import EmptyState from '#lib/components/ui/EmptyState.svelte';
	import OrderList from '#lib/components/service/order/OrderList.svelte';
	import { KINDS, type ItemKind, type ServiceOrder } from '#lib/content/order.js';
	import { cueKey, type OrderRow } from '#lib/order-doc.js';
	import { linesOf } from '#lib/order-rows.js';
	import { serviceName } from '#lib/catalog.js';
	import type { JobTone, ServiceName } from '#lib/team.js';

	let {
		rows,
		jobs,
		service,
		limit = 8
	}: { rows: OrderRow[]; jobs: JobTone[]; service: ServiceName; limit?: number } = $props();

	const lines = $derived.by(() => {
		const sections: ServiceOrder['sections'] = [];
		for (const r of rows) {
			const title = String(r.title ?? '').trim();
			if (r.archived || !title) continue;
			const kind = KINDS.some((k) => k.key === r.kind) ? (r.kind as ItemKind) : 'talk';
			const section = String(r.section ?? '').trim() || 'Service';
			const cues = Object.fromEntries(jobs.map((j) => [j, String(r[cueKey(j)] ?? '').trim()]));
			const last = sections[sections.length - 1];
			const item = { id: r.id, title, kind, cues };
			if (last && last.title === section) last.items.push(item);
			else sections.push({ title: section, items: [item] });
		}
		return linesOf({ service, jobs, sections }, null);
	});
</script>

{#if !lines.length}
	<EmptyState variant="line" title="Nothing to show yet. Give an item a title." />
{:else}
	<OrderList
		lines={lines.slice(0, limit)}
		label="The usual {serviceName(service)} order"
		mine={jobs.slice(0, 1)}
	/>
	{#if lines.length > limit}<p class="more">and {lines.length - limit} more items</p>{/if}
{/if}

<style>
	.more {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
</style>
