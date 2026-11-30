<script lang="ts">
	import AdminList from '#lib/components/library/AdminList.svelte';
	import FlagList from '#lib/components/library/FlagList.svelte';
	import { Button } from '#lib/components/ui/index.js';
	import AdminHeader from '../../AdminHeader.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<AdminHeader title="Documents and manuals" lede="Add what is on paper, and keep it up to date.">
	{#snippet actions()}
		<Button href="/admin/wiki/library/add" icon="plus">Add to the library</Button>
		<Button href="/wiki/library" variant="secondary">See it as the team does</Button>
	{/snippet}
</AdminHeader>
<FlagList flags={data.flags} />
<AdminList {data} message={form?.message ?? null} />
