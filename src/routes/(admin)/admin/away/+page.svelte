<script lang="ts">
	// The Away check: where the hub and the rota disagree about who is away .
	import AwayCheck from '#lib/components/admin/AwayCheck.svelte';
	import AdminHeader from '../AdminHeader.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const status = $derived(
		data.diffs.length ? `${data.diffs.length} to settle` : 'The hub and the rota agree'
	);
</script>

<AdminHeader {status} />

<AwayCheck diffs={data.diffs} last={data.last} canEdit={data.canEdit} />
