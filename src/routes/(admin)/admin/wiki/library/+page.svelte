<script lang="ts">
	import AdminList from '#lib/components/library/AdminList.svelte';
	import FlagList from '#lib/components/library/FlagList.svelte';
	import { Button } from '#lib/components/ui/index.js';
	import AdminHeader from '../../AdminHeader.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<!-- The document library sits beside the guides: the back link is the way across. -->
<AdminHeader
	title="Documents and manuals"
	lede="Add what is on paper, and keep it up to date."
	status="{data.docs.length} {data.docs.length === 1 ? 'document' : 'documents'}{data.archived
		.length
		? `, ${data.archived.length} archived`
		: ''}."
	back={{ href: '/admin/wiki', label: 'Guides' }}
>
	{#snippet actions()}
		<Button href="/admin/wiki/library/add" icon="plus">Add to the library</Button>
		<Button href="/wiki/library" variant="secondary">See it as the team does</Button>
	{/snippet}
</AdminHeader>
<FlagList flags={data.flags} />
<AdminList {data} message={form?.message ?? null} />
