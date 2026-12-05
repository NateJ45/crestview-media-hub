<script lang="ts">
	// Media requests for leaders and church staff: the board for leaders, "My requests" for
	// everyone (RequestsBoard). The header's one line of state is the count waiting.
	import RequestsBoard from '#lib/components/requests/RequestsBoard.svelte';
	import AdminHeader from '../AdminHeader.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const waiting = $derived((data.board?.cards ?? []).filter((c) => c.stage === 'new').length);
	const status = $derived(
		data.board
			? waiting
				? `${waiting} new, waiting for a leader. Nothing here emails anyone.`
				: 'Nothing is waiting for a leader. Nothing here emails anyone.'
			: 'Your requests to the Media Team. Nothing here emails anyone.'
	);
</script>

<AdminHeader {status} />
<RequestsBoard {data} {form} />
