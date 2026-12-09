<script lang="ts">
	// Assigned learning, leaders' side (docs/REFERENCE.md "Assigned learning", DESIGN.md "Assigned
	// learning"). One table of what has been given ("Who has what"); the header's one "Give
	// learning" button opens the form in a Sheet. The pieces are in src/lib/components/learning.
	// Nothing here is red; ending takes a row off a list and deletes nothing. A course's or guide's
	// "Assign" arrives with ?give=kind:ref (read here in the page, never in the load) and opens the
	// form on that thing.
	import { page } from '$app/state';
	import AdminHeader from '../../AdminHeader.svelte';
	import AssignBoard from '#lib/components/learning/AssignBoard.svelte';
	import AssignGive from '#lib/components/learning/AssignGive.svelte';
	import { giveParam } from '#lib/learning-assign.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const start = $derived(giveParam(page.url.searchParams.get('give')));
	let giving = $state(false);
	let opened = false;
	$effect(() => {
		if (start && !opened) {
			opened = true;
			giving = true;
		}
	});
	const give = () => (giving = true);
</script>

<AdminHeader
	title="Assigned learning"
	lede="Give a course, guide, path or link to people. Nothing on the Training tab changes."
	primary={{ label: 'Give learning', icon: 'plus', onclick: give }}
/>

<AssignBoard board={data.board} today={data.today} ongive={give} />

<AssignGive
	bind:open={giving}
	things={data.things}
	people={data.board.map((p) => p.person)}
	today={data.today}
	{start}
/>
