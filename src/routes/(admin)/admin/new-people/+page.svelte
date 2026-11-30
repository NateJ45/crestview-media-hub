<script lang="ts">
	// New people: one card each, the ones that need something first.
	import NewPeople from '#lib/components/admin/NewPeople.svelte';
	import AdminHeader from '../AdminHeader.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<AdminHeader
	status="{data.people.length} {data.people.length === 1
		? 'person'
		: 'people'} in their first eight weeks"
/>

<NewPeople people={data.people} />
