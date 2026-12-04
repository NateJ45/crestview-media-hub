<script lang="ts">
	// An error inside the leaders' area stays inside it: the sidebar, top rail and phone bar are
	// the (admin) layout's, so a refused or missing page never drops a signed-in leader onto the
	// public shell. A page only admins may open says "For the hub's admins" (the guard marks it
	// `adminOnly`). docs/DESIGN.md "Error pages".
	import HubError from '#lib/components/team/HubError.svelte';
</script>

<HubError admin />
