<script lang="ts">
	// The "?" sheet in chat: the same key list as Settings, Keybinds.
	import Sheet from '../ui/Sheet.svelte';
	import KeysList from './KeysList.svelte';

	let { open = $bindable(false) }: { open?: boolean } = $props();
</script>

<Sheet bind:open title="Keys in chat" width="narrow" closeLabel="Close">
	<KeysList />
</Sheet>
