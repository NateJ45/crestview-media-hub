<script lang="ts">
	import GearAdmin from '#lib/components/gear/GearAdmin.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<GearAdmin
	items={data.items}
	archived={data.archived}
	faults={data.faults}
	guides={data.guides}
	photos={data.photos}
	library={data.library}
	message={form && 'message' in form ? String(form.message) : null}
/>
