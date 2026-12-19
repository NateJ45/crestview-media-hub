<script lang="ts">
	// The Fill sheet for one place, for a page that is not the service page (Many weeks'
	// `PlacesSheet`): "Camera, Contemporary, 9:00 am" over the same list of people the service
	// page's own panel shows (`PickPeople`), posting to that date's page.
	import { Sheet } from '#lib/components/ui/index.js';
	import type { LeadSeat } from '#lib/service-lead.js';
	import PickPeople from './PickPeople.svelte';

	let {
		open = $bindable(false),
		seat,
		title,
		who,
		path
	}: {
		open?: boolean;
		seat: LeadSeat | null;
		/** "Camera, Contemporary, 9:00 am". */
		title: string;
		/** The first name the page shows for whoever holds the place now. */
		who: string;
		/** The service page the writes go to. */
		path?: string;
	} = $props();
</script>

<Sheet bind:open {title} subtitle={seat?.person ? `Now: ${who}` : 'Nobody yet'}>
	{#if seat}
		{#key seat.key}<PickPeople seats={[seat]} {path} ondone={() => (open = false)} />{/key}
	{/if}
</Sheet>
