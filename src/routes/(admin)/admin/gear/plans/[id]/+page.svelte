<script lang="ts">
	// One booth map plan, for a leader.
	import PlanEditor from '#lib/components/gear/PlanEditor.svelte';
	import { PageHeader } from '#lib/components/ui/index.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<svelte:head>
	<title>{data.plan.name} · Plans · Gear · Hub settings · Crestview Media &amp; Worship</title>
</svelte:head>

<div class="adm-col">
	<PageHeader
		title={data.plan.name}
		back={{ href: '/my/gear/map?view=manage#plans', label: 'Plans' }}
		lede="{data.room}: {data.mapName}"
	/>
	<PlanEditor
		plan={data.plan}
		room={data.room}
		parts={data.parts}
		list={data.list}
		problems={form && 'problems' in form ? form.problems : {}}
		message={form && 'message' in form ? String(form.message) : ''}
	/>
</div>
