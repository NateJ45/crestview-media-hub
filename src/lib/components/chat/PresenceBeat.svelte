<script lang="ts">
	// Mounted once in the team frame while chat is open to the person: the presence heartbeat
	// (`chat-presence.svelte.ts`). Draws nothing.
	import { onDestroy, onMount } from 'svelte';
	import { presence } from '#lib/chat-presence.svelte.js';

	onMount(() => presence.start());
	onDestroy(() => presence.stop());
</script>
