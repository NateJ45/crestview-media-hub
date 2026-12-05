<script lang="ts">
	import LicenceList from '#lib/components/admin/LicenceList.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<LicenceList
	today={data.today}
	licences={data.licences}
	archived={data.archived}
	message={form && 'message' in form ? String(form.message) : null}
/>
