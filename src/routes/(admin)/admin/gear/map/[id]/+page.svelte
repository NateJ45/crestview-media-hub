<script lang="ts">
	import MapEditor from '#lib/components/gear/MapEditor.svelte';
	import WorthReplacing from '#lib/components/gear/WorthReplacing.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<svelte:head>
	<title>Edit booth map · Gear · Hub settings · Crestview Media &amp; Worship</title>
</svelte:head>

{#key data.map.id}
	<MapEditor
		id={data.map.id}
		initial={{
			name: data.map.name,
			room: data.map.room,
			kind: data.map.kind,
			width: data.map.width,
			height: data.map.height,
			boxes: data.map.boxes,
			lines: data.map.lines
		}}
		expected={data.map.updatedAt}
		gear={data.gear}
		rooms={data.rooms}
		taken={data.taken}
		ports={data.ports}
		suggestions={data.suggestions}
		plans={data.plans}
		problems={form && 'problems' in form ? form.problems : {}}
		serverMessage={form && 'message' in form && !('saved' in form) ? String(form.message) : null}
	/>
{/key}

{#if data.replacing}
	<div class="adm-col">
		<WorthReplacing mapId={data.map.id} rows={data.replacing} />
	</div>
{/if}
