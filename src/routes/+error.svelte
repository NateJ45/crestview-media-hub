<script lang="ts">
	// Every error, inside the public shell (corners, Dock, footer). The words, buttons and the list
	// of places are ErrorBody; DESIGN.md "Error pages".
	import { page } from '$app/state';
	import ErrorBody from '#lib/components/site/ErrorBody.svelte';
	import PublicShell from '#lib/components/site/PublicShell.svelte';
	import WikiSearch from '#lib/components/wiki/WikiSearch.svelte';
</script>

<PublicShell>
	<ErrorBody />
</PublicShell>
<!-- The public shell has no palette; signed-in people get it here so Search works. -->
{#if page.status === 404 && page.data.signedIn}<WikiSearch />{/if}
