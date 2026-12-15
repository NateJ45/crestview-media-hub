<script lang="ts">
	// One map's cable schedule: every line, by kind and tag. A table on the screen (a card per row
	// on a phone), a plain table when printed (Letter landscape, with the title block) and a CSV
	// download. A filter by kind. Read only.
	import { page } from '$app/state';
	import {
		Button,
		DataTable,
		EmptyState,
		PageHeader,
		Toolbar,
		ViewMenu
	} from '#lib/components/ui/index.js';
	import CablePrint from '#lib/components/gear/CablePrint.svelte';
	import GearTabs from '#lib/components/gear/GearTabs.svelte';
	import TitleBlock from '#lib/components/gear/TitleBlock.svelte';
	import type { Column } from '#lib/components/ui/data-table.js';
	import type { CableRow } from '#lib/gear-cables.js';
	import {
		cablesCsvHref,
		LINE_KINDS,
		LINE_KIND_INFO,
		mapHref,
		type LineKind
	} from '#lib/gear-map.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const present = $derived(LINE_KINDS.filter((k) => data.rows.some((r) => r.kind === k)));
	const asked = page.url.searchParams.get('kind') ?? '';
	let kind = $state<LineKind | 'all'>(
		(LINE_KINDS as readonly string[]).includes(asked) ? (asked as LineKind) : 'all'
	);
	const rows = $derived(kind === 'all' ? data.rows : data.rows.filter((r) => r.kind === kind));
	const end = (name: string, port: string) => (port ? `${name}, ${port}` : name);

	const columns: Column<CableRow>[] = [
		{ key: 'tag', label: 'Tag', role: 'primary', sortable: true, minWidth: '7rem' },
		{ key: 'from', label: 'From', role: 'secondary', value: (r) => end(r.from, r.fromPort) },
		{ key: 'to', label: 'To', role: 'secondary', value: (r) => end(r.to, r.toPort) },
		{ key: 'kindWord', label: 'Kind', role: 'meta' },
		{ key: 'channels', label: 'Channels', type: 'number', role: 'meta' },
		{ key: 'status', label: 'Status', role: 'meta' },
		{ key: 'display', label: 'Display', role: 'hide' },
		{ key: 'label', label: 'Label', role: 'detail' }
	];
</script>

<svelte:head>
	<title>{data.map.room} cables · Gear · Crestview Media &amp; Worship</title>
</svelte:head>

<div class="page-wrap page-col">
	<span class="screen-only">
		<PageHeader title={data.map.room} back={{ href: mapHref(data.map.id), label: 'Map' }} />
		<GearTabs current="cables" mapId={data.map.id} />
	</span>

	<!-- The title block is the printed sheet's heading; on screen the page title and tab say the same. -->
	<div class="print-only">
		<TitleBlock
			what="Cable schedule"
			name={data.map.name}
			room={data.map.room}
			printed={data.printed}
			saved={data.map.updatedAt}
		/>
	</div>

	{#if data.rows.length}
		<div class="screen-only">
			<DataTable {columns} {rows} rowKey={(r) => r.id} caption="Cables on this map">
				{#snippet toolbar()}
					<Toolbar label="Filter the cables">
						{#snippet start()}
							<ViewMenu
								label="Kind"
								options={[
									{ value: 'all', label: 'All', count: data.rows.length },
									...present.map((k) => ({
										value: k,
										label: LINE_KIND_INFO[k].word,
										count: data.rows.filter((r) => r.kind === k).length
									}))
								]}
								value={kind}
								onpick={(v) => (kind = v as LineKind | 'all')}
							/>
						{/snippet}
						{#snippet trail()}
							<Button icon="print" variant="secondary" size="sm" onclick={() => window.print()}>
								Print or save as PDF
							</Button>
							<Button
								variant="secondary"
								size="sm"
								href={cablesCsvHref(data.map.id, kind === 'all' ? '' : kind)}
								download
							>
								Download CSV
							</Button>
						{/snippet}
					</Toolbar>
				{/snippet}
			</DataTable>
		</div>

		<CablePrint {rows} />
	{:else}
		<EmptyState title="No cables on this map yet" icon="route">
			A cable shows here once a leader draws a line between two boxes.
		</EmptyState>
	{/if}
</div>
