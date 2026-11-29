<script lang="ts">
	import { enhance } from '$app/forms';
	import Notice from '#lib/components/content/Notice.svelte';
	import LibraryForm from '#lib/components/library/LibraryForm.svelte';
	import { Button } from '#lib/components/ui/index.js';
	import AdminHeader from '../../../AdminHeader.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	let saved = $state('');
</script>

<AdminHeader
	title="Edit: {data.doc.title}"
	lede="Changes are recorded. A replaced file is kept."
	back={{ href: '/admin/wiki/library', label: 'All documents' }}
>
	{#snippet actions()}
		<Button href="/wiki/library/{data.doc.id}" variant="secondary">View</Button>
		<form method="post" action="?/archive" use:enhance>
			<Button type="submit" variant="danger">Archive</Button>
		</form>
	{/snippet}
</AdminHeader>

{#if saved}<Notice>{saved}</Notice>{/if}

{#key data.doc.id}
	<LibraryForm
		item={data.doc}
		gear={data.gear}
		guides={data.guides}
		others={data.others}
		onsaved={(s) => {
			saved = `Saved ${s.title}.${s.searchable ? '' : ' Not searchable inside yet.'}`;
			window.scrollTo({ top: 0 });
		}}
	/>
{/key}
