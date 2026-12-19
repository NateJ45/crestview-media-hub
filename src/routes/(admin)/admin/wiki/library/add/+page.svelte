<script lang="ts">
	import SavedList from '#lib/components/library/SavedList.svelte';
	import LibraryForm from '#lib/components/library/LibraryForm.svelte';
	import { prefersReducedMotion } from '#lib/motion.js';
	import AdminHeader from '../../../AdminHeader.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	let added = $state<{ id: string; title: string; searchable: boolean }[]>([]);
</script>

<AdminHeader
	title="Add to the library"
	back={{ href: '/admin/wiki?kind=documents', label: 'All documents' }}
/>

<SavedList {added} />

<LibraryForm
	quick
	gear={data.gear}
	guides={data.guides}
	others={data.others}
	onsaved={(saved) => {
		added = [saved, ...added].slice(0, 5);
		window.scrollTo({ top: 0, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
	}}
/>
